'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { Conversation, Message, MessageReceipt, UserProfile } from '@/lib/types';
import {
  Phone, Video, Search, PanelRight, Send, Paperclip, Smile,
  Mic, Square, Reply, Edit2, Trash2, Star, Pin, Check, CheckCheck,
  X, FileText, Download, ArrowDown, ArrowLeft, Loader2
} from 'lucide-react';

interface ChatWindowProps {
  conversation: Conversation;
  currentUser: UserProfile;
  onToggleRightPanel: () => void;
  onStartCall: (type: 'audio' | 'video') => void;
  onBack?: () => void;
}

const QUICK_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🔥'];

export function ChatWindow({
  conversation,
  currentUser,
  onToggleRightPanel,
  onStartCall,
  onBack,
}: ChatWindowProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editingMsg, setEditingMsg] = useState<Message | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [typingUsers, setTypingUsers] = useState<string[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [showScrollBtn, setShowScrollBtn] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const otherMember =
    conversation.type === 'direct'
      ? conversation.members?.find((m) => m.user_id !== currentUser.id)?.users
      : null;

  const chatTitle =
    conversation.type === 'group'
      ? conversation.name || 'Group Chat'
      : otherMember?.display_name || 'User';

  const isOnline = otherMember?.last_seen
    ? Date.now() - new Date(otherMember.last_seen).getTime() < 2 * 60 * 1000
    : false;

  const loadMessages = useCallback(async () => {
    const { data } = await supabase
      .from('messages')
      .select(`
        *,
        sender:users!messages_sender_id_fkey(*),
        attachments(*),
        reactions:message_reactions(*),
        receipts:message_receipts(*)
      `)
      .eq('conversation_id', conversation.id)
      .order('created_at', { ascending: true });

    if (data) {
      const typedMessages = data as Message[];
      setMessages(typedMessages);

      const unreadIds = typedMessages
        .filter(
          (m) =>
            m.sender_id !== currentUser.id &&
            !m.receipts?.some((r: MessageReceipt) => r.user_id === currentUser.id && r.status === 'read')
        )
        .map((m) => m.id);

      if (unreadIds.length > 0) {
        await supabase.from('message_receipts').upsert(
          unreadIds.map((id) => ({
            message_id: id,
            user_id: currentUser.id,
            status: 'read',
            updated_at: new Date().toISOString(),
          })),
          { onConflict: 'message_id,user_id' }
        );
      }
    }
  }, [conversation.id, currentUser.id]);

  useEffect(() => {
    setMessages([]);
    setReplyTo(null);
    setEditingMsg(null);
    setSelectedFile(null);
    setFilePreview(null);
    loadMessages();
  }, [conversation.id, loadMessages]);

  useEffect(() => {
    const channel = supabase
      .channel(`room-${conversation.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversation.id}` },
        () => loadMessages()
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'message_reactions' }, () => loadMessages())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'message_receipts' }, () => loadMessages())
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        if (payload.userId !== currentUser.id) {
          setTypingUsers((prev) => (prev.includes(payload.name) ? prev : [...prev, payload.name]));
          setTimeout(() => {
            setTypingUsers((prev) => prev.filter((n) => n !== payload.name));
          }, 2500);
        }
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [conversation.id, currentUser.id, loadMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleTyping = (val: string) => {
    setText(val);
    if (typingTimeoutRef.current) return;
    supabase.channel(`room-${conversation.id}`).send({
      type: 'broadcast',
      event: 'typing',
      payload: { userId: currentUser.id, name: currentUser.display_name },
    });
    typingTimeoutRef.current = setTimeout(() => {
      typingTimeoutRef.current = null;
    }, 1500);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      alert('Max file size is 25MB.');
      return;
    }
    setSelectedFile(file);
    if (file.type.startsWith('image/')) {
      setFilePreview(URL.createObjectURL(file));
    } else {
      setFilePreview(null);
    }
  };

  const uploadAttachment = async (file: File) => {
    const cleanName = `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const path = `${conversation.id}/${cleanName}`;
    const { error } = await supabase.storage.from('attachments').upload(path, file);
    if (error) throw error;
    const { data } = supabase.storage.from('attachments').getPublicUrl(path);
    return data.publicUrl;
  };

  const sendMessage = async (overrideFile?: File) => {
    const fileToSend = overrideFile || selectedFile;
    if ((!text.trim() && !fileToSend) || sending) return;
    setSending(true);

    try {
      if (editingMsg) {
        await supabase
          .from('messages')
          .update({ content: text.trim(), edited_at: new Date().toISOString() })
          .eq('id', editingMsg.id);
        setEditingMsg(null);
        setText('');
        return;
      }

      let msgType: Message['message_type'] = 'text';
      if (fileToSend) {
        if (fileToSend.type.startsWith('image/')) msgType = 'image';
        else if (fileToSend.type.startsWith('video/')) msgType = 'video';
        else if (fileToSend.type.startsWith('audio/')) msgType = 'audio';
        else msgType = 'file';
      }

      const { data: inserted, error } = await supabase
        .from('messages')
        .insert({
          conversation_id: conversation.id,
          sender_id: currentUser.id,
          content: text.trim() || (fileToSend ? fileToSend.name : ''),
          message_type: msgType,
          reply_to: replyTo?.id || null,
        })
        .select()
        .single();

      if (error || !inserted) throw error;

      if (fileToSend) {
        const publicUrl = await uploadAttachment(fileToSend);
        await supabase.from('attachments').insert({
          message_id: inserted.id,
          file_url: publicUrl,
          file_name: fileToSend.name,
          file_type: fileToSend.type || 'application/octet-stream',
          file_size: fileToSend.size,
        });
      }

      setText('');
      setReplyTo(null);
      setSelectedFile(null);
      setFilePreview(null);
      loadMessages();
    } catch (err) {
      console.error('Send error:', err);
    } finally {
      setSending(false);
    }
  };

  const toggleVoiceRecord = async () => {
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (e) => audioChunksRef.current.push(e.data);
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const voiceFile = new File([blob], `voice_${Date.now()}.webm`, { type: 'audio/webm' });
        await sendMessage(voiceFile);
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
    } catch {
      alert('Microphone permission denied.');
    }
  };

  const toggleReaction = async (messageId: string, emoji: string) => {
    const existing = messages
      .find((m) => m.id === messageId)
      ?.reactions?.find((r) => r.user_id === currentUser.id && r.emoji === emoji);

    if (existing) {
      await supabase.from('message_reactions').delete().eq('id', existing.id);
    } else {
      await supabase.from('message_reactions').insert({
        message_id: messageId,
        user_id: currentUser.id,
        emoji,
      });
    }
  };

  const togglePin = async (msg: Message) => {
    await supabase.from('messages').update({ is_pinned: !msg.is_pinned }).eq('id', msg.id);
  };

  const toggleStar = async (msg: Message) => {
    await supabase.from('messages').update({ is_starred: !msg.is_starred }).eq('id', msg.id);
  };

  const deleteMessage = async (id: string) => {
    await supabase.from('messages').delete().eq('id', id);
  };

  const pinnedMsg = messages.find((m) => m.is_pinned);
  const visibleMessages = searchQuery.trim()
    ? messages.filter((m) => m.content?.toLowerCase().includes(searchQuery.toLowerCase()))
    : messages;

  return (
    <main className="flex-1 flex flex-col bg-[var(--bg-chat)] min-w-0 h-full relative">
      <header className="h-16 px-4 md:px-5 border-b border-[var(--border-color)] bg-[var(--bg-sidebar)] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          {onBack && (
            <button
              onClick={onBack}
              className="md:hidden p-1.5 -ml-1 rounded-lg hover:bg-[var(--bg-main)] text-[var(--text-secondary)] cursor-pointer"
              title="Back to chats"
            >
              <ArrowLeft size={20} />
            </button>
          )}
          <div className="w-10 h-10 rounded-full bg-[var(--accent)]/20 text-[var(--accent)] font-bold flex items-center justify-center uppercase shrink-0">
            {chatTitle[0]}
          </div>
          <div className="min-w-0">
            <h2 className="font-semibold text-sm truncate">{chatTitle}</h2>
            <p className="text-xs text-[var(--text-secondary)] truncate">
              {typingUsers.length > 0 ? (
                <span className="text-[var(--accent)] font-medium">{typingUsers.join(', ')} typing...</span>
              ) : conversation.type === 'group' ? (
                `${conversation.members?.length || 0} members`
              ) : isOnline ? (
                <span className="text-emerald-400">● Online</span>
              ) : (
                `Last seen ${otherMember?.last_seen ? new Date(otherMember.last_seen).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'recently'}`
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 md:gap-1.5 text-[var(--text-secondary)]">
          <button
            onClick={() => onStartCall('audio')}
            className="p-2 rounded-lg hover:bg-[var(--bg-main)] hover:text-[var(--accent)] cursor-pointer"
            title="Voice Call"
          >
            <Phone size={18} />
          </button>
          <button
            onClick={() => onStartCall('video')}
            className="p-2 rounded-lg hover:bg-[var(--bg-main)] hover:text-[var(--accent)] cursor-pointer"
            title="Video Call"
          >
            <Video size={18} />
          </button>
          <button
            onClick={() => {
              setShowSearch(!showSearch);
              setSearchQuery('');
            }}
            className="p-2 rounded-lg hover:bg-[var(--bg-main)] cursor-pointer"
            title="Search in Chat"
          >
            <Search size={18} />
          </button>
          <button
            onClick={onToggleRightPanel}
            className="p-2 rounded-lg hover:bg-[var(--bg-main)] cursor-pointer"
            title="Chat Info & Media"
          >
            <PanelRight size={18} />
          </button>
        </div>
      </header>

      {showSearch && (
        <div className="px-5 py-2 bg-[var(--bg-sidebar)] border-b border-[var(--border-color)] flex items-center gap-2">
          <Search size={15} className="text-[var(--text-secondary)]" />
          <input
            type="text"
            autoFocus
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search messages in this chat..."
            className="flex-1 bg-transparent text-xs focus:outline-none"
          />
          <button onClick={() => setShowSearch(false)} className="cursor-pointer">
            <X size={15} />
          </button>
        </div>
      )}

      {pinnedMsg && (
        <div className="px-5 py-2 bg-[var(--accent)]/10 border-b border-[var(--accent)]/20 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 truncate">
            <Pin size={14} className="text-[var(--accent)] shrink-0" />
            <span className="truncate">{pinnedMsg.content}</span>
          </div>
          <button onClick={() => togglePin(pinnedMsg)} className="text-[var(--text-secondary)] hover:text-red-400 cursor-pointer">
            <X size={14} />
          </button>
        </div>
      )}

      <div
        ref={scrollContainerRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          setShowScrollBtn(el.scrollHeight - el.scrollTop - el.clientHeight > 250);
        }}
        className="flex-1 overflow-y-auto p-4 md:p-5 space-y-3"
      >
        {visibleMessages.map((msg, idx) => {
          const isMe = msg.sender_id === currentUser.id;
          const prevDate = idx > 0 ? new Date(visibleMessages[idx - 1].created_at).toDateString() : null;
          const currDate = new Date(msg.created_at).toDateString();
          const repliedMessage = msg.reply_to ? messages.find((m) => m.id === msg.reply_to) : null;
          const isRead = msg.receipts?.some((r) => r.user_id !== currentUser.id && r.status === 'read');
          const attachment = msg.attachments?.[0];

          return (
            <div key={msg.id}>
              {prevDate !== currDate && (
                <div className="flex justify-center my-3">
                  <span className="px-3 py-1 rounded-full text-[11px] bg-[var(--bg-sidebar)] border border-[var(--border-color)] text-[var(--text-secondary)]">
                    {currDate}
                  </span>