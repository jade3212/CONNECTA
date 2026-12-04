'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Attachment, Conversation, Message, UserProfile } from '@/lib/types';
import { Users, Image as ImageIcon, FileText, Star, LogOut, BellOff, Bell, Ban, X } from 'lucide-react';

interface RightPanelProps {
  conversation: Conversation;
  currentUser: UserProfile;
  onRefresh: () => void;
  onClose?: () => void;
}

export function RightPanel({ conversation, currentUser, onRefresh, onClose }: RightPanelProps) {
  const [media, setMedia] = useState<Attachment[]>([]);
  const [files, setFiles] = useState<Attachment[]>([]);
  const [starred, setStarred] = useState<Message[]>([]);
  const [isBlocked, setIsBlocked] = useState(false);

  const myMember = conversation.members?.find((m) => m.user_id === currentUser.id);
  const otherUser =
    conversation.type === 'direct'
      ? conversation.members?.find((m) => m.user_id !== currentUser.id)?.users
      : null;

  useEffect(() => {
    const loadExtras = async () => {
      const { data: msgs } = await supabase
        .from('messages')
        .select('*, attachments(*)')
        .eq('conversation_id', conversation.id)
        .order('created_at', { ascending: false });

      if (msgs) {
        const typedMsgs = msgs as Message[];
        setStarred(typedMsgs.filter((m) => m.is_starred));
        const allAttachments = typedMsgs.flatMap((m) => m.attachments || []);
        setMedia(allAttachments.filter((a) => a.file_type.startsWith('image/') || a.file_type.startsWith('video/')));
        setFiles(allAttachments.filter((a) => !a.file_type.startsWith('image/') && !a.file_type.startsWith('video/')));
      }

      if (otherUser) {
        const { data: blockRow } = await supabase
          .from('user_blocks')
          .select('id')
          .eq('blocker_id', currentUser.id)
          .eq('blocked_id', otherUser.id)
          .maybeSingle();
        setIsBlocked(!!blockRow);
      }
    };
    loadExtras();
  }, [conversation.id, currentUser.id, otherUser]);

  const toggleMute = async () => {
    if (!myMember) return;
    await supabase
      .from('conversation_members')
      .update({ is_muted: !myMember.is_muted })
      .eq('id', myMember.id);
    onRefresh();
  };

  const toggleBlock = async () => {
    if (!otherUser) return;
    if (isBlocked) {
      await supabase
        .from('user_blocks')
        .delete()
        .eq('blocker_id', currentUser.id)
        .eq('blocked_id', otherUser.id);
      setIsBlocked(false);
    } else {
      await supabase.from('user_blocks').insert({
        blocker_id: currentUser.id,
        blocked_id: otherUser.id,
      });
      setIsBlocked(true);
    }
  };

  const leaveGroup = async () => {
    if (!myMember) return;
    await supabase.from('conversation_members').delete().eq('id', myMember.id);
    onRefresh();
  };

  return (
    <aside className="fixed inset-y-0 right-0 z-40 md:static w-80 bg-[var(--bg-sidebar)] border-l border-[var(--border-color)] overflow-y-auto p-5 space-y-6 shrink-0 shadow-2xl md:shadow-none">
      {onClose && (
        <div className="flex justify-end md:hidden">
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-[var(--bg-main)] cursor-pointer">
            <X size={18} />
          </button>
        </div>
      )}

      <div className="flex flex-col items-center text-center">
        {otherUser?.avatar_url && conversation.type === 'direct' ? (
          <img src={otherUser.avatar_url} alt={otherUser.display_name} className="w-16 h-16 rounded-full object-cover" />
        ) : (
          <div className="w-16 h-16 rounded-full bg-[var(--accent)]/20 text-[var(--accent)] text-xl font-bold flex items-center justify-center uppercase">
            {(conversation.type === 'group' ? conversation.name?.[0] : otherUser?.display_name?.[0]) || 'C'}
          </div>
        )}
        <h3 className="font-semibold text-base mt-3">
          {conversation.type === 'group' ? conversation.name : otherUser?.display_name}
        </h3>
        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
          {conversation.type === 'group'
            ? conversation.description || `${conversation.members?.length || 0} members`
            : `@${otherUser?.username} • ${otherUser?.about || ''}`}
        </p>

        <div className="mt-3 flex gap-2">
          <button
            onClick={toggleMute}
            className="px-3 py-1.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-color)] text-xs flex items-center gap-1.5 cursor-pointer"
          >
            {myMember?.is_muted ? <Bell size={14} /> : <BellOff size={14} />}
            {myMember?.is_muted ? 'Unmute' : 'Mute'}
          </button>

          {conversation.type === 'direct' && otherUser && (
            <button
              onClick={toggleBlock}
              className={`px-3 py-1.5 rounded-xl border text-xs flex items-center gap-1.5 cursor-pointer ${
                isBlocked
                  ? 'bg-red-500 text-white border-red-500'
                  : 'bg-[var(--bg-main)] border-[var(--border-color)] text-red-400'
              }`}
            >
              <Ban size={14} />
              {isBlocked ? 'Unblock' : 'Block'}
            </button>
          )}
        </div>
      </div>

      {conversation.type === 'group' && (
        <div>
          <h4 className="text-xs font-semibold uppercase text-[var(--text-secondary)] flex items-center gap-1.5 mb-2">
            <Users size={14} /> Members ({conversation.members?.length || 0})
          </h4>
          <div className="space-y-2">
            {conversation.members?.map((m) => (
              <div key={m.id} className="flex items-center justify-between text-xs">
                <span>{m.users?.display_name}</span>
                <span className="px-2 py-0.5 rounded-md bg-[var(--bg-main)] text-[10px] text-[var(--text-secondary)]">
                  {m.role}
                </span>
              </div>
            ))}
          </div>
          <button
            onClick={leaveGroup}
            className="mt-3 w-full py-2 rounded-xl bg-red-500/10 text-red-400 text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut size={14} /> Leave Group
          </button>
        </div>
      )}