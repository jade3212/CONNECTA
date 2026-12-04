"use client";

import React, { useState, useEffect, useRef } from "react";
import { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import {
  User as UserIcon,
  AtSign,
  Mail,
  Lock,
  Share2,
  ArrowRight,
  Loader2,
  MessageSquare,
  Users,
  Phone,
  PhoneOff,
  Video,
  Mic,
  MicOff,
  VideoOff,
  Settings,
  LogOut,
  Search,
  Send,
  ShieldCheck,
  RefreshCw,
  Plus,
  X,
  Check,
  CheckCheck,
  Paperclip,
  FileText,
  Bell,
  Ban,
  ShieldAlert,
} from "lucide-react";

interface ProfileUser {
  id: string;
  display_name: string;
  username: string;
  email: string;
  avatar_url?: string;
  status?: string;
}

interface ConversationItem {
  id: string;
  type: "direct" | "group";
  name: string | null;
  otherUser?: ProfileUser;
}

interface ChatMessage {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  message_type?: string;
  attachment_url?: string | null;
  attachment_name?: string | null;
  created_at: string;
}

interface ReactionItem {
  id: string;
  message_id: string;
  user_id: string;
  emoji: string;
}

interface ReceiptItem {
  message_id: string;
  user_id: string;
}

interface NotificationItem {
  id: string;
  user_id: string;
  title: string;
  body: string;
  is_read: boolean;
  created_at: string;
}

const QUICK_EMOJIS = ["👍", "❤️", "😂", "🔥", "😮"];

export default function Home() {
  // Auth & Session State
  const [user, setUser] = useState<User | null>(null);
  const [myProfile, setMyProfile] = useState<ProfileUser | null>(null);
  const [loadingSession, setLoadingSession] = useState(true);

  // Auth Form State
  const [isSignUp, setIsSignUp] = useState(true);
  const [awaitingOtp, setAwaitingOtp] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // 3-Panel Home Chat State
  const [activeTab, setActiveTab] = useState<
    "chats" | "people" | "notifications"
  >("chats");
  const [allUsers, setAllUsers] = useState<ProfileUser[]>([]);
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeChat, setActiveChat] = useState<ConversationItem | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [reactions, setReactions] = useState<ReactionItem[]>([]);
  const [receipts, setReceipts] = useState<ReceiptItem[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [sendingMsg, setSendingMsg] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);

  // Blocks, Notifications & Typing State
  const [blockedIds, setBlockedIds] = useState<string[]>([]);
  const [blockedByIds, setBlockedByIds] = useState<string[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [typingUser, setTypingUser] = useState<string | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Group Creation Modal State
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [selectedGroupMembers, setSelectedGroupMembers] = useState<string[]>([]);
  const [creatingGroup, setCreatingGroup] = useState(false);

  // WebRTC Voice / Video Call State
  const [callState, setCallState] = useState<
    "idle" | "calling" | "incoming" | "connected"
  >("idle");
  const [isVideoCall, setIsVideoCall] = useState(false);
  const [incomingCallData, setIncomingCallData] = useState<{
    fromId: string;
    fromName: string;
    isVideo: boolean;
    offer: RTCSessionDescriptionInit;
  } | null>(null);
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);

  const peerRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);

  // 1. Check active session on load
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const currentUser = data.session?.user ?? null;
      setUser(currentUser);
      if (currentUser) {
        loadUserData(currentUser.id);
      } else {
        setLoadingSession(false);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const currentUser = session?.user ?? null;
      setUser(currentUser);
      if (currentUser) {
        loadUserData(currentUser.id);
      } else {
        setMyProfile(null);
        setLoadingSession(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  // 2. Load profile, users, conversations, blocks & notifications
  const loadUserData = async (userId: string) => {
    try {
      const { data: profile } = await supabase
        .from("users")
        .select("*")
        .eq("id", userId)
        .maybeSingle();

      if (profile) setMyProfile(profile);

      const { data: usersList } = await supabase
        .from("users")
        .select("*")
        .neq("id", userId)
        .order("display_name", { ascending: true });

      const otherUsers = usersList || [];
      setAllUsers(otherUsers);

      // Load blocks
      const { data: blockRows } = await supabase
        .from("user_blocks")
        .select("blocker_id, blocked_id");

      if (blockRows) {
        setBlockedIds(
          blockRows
            .filter((b) => b.blocker_id === userId)
            .map((b) => b.blocked_id)
        );
        setBlockedByIds(
          blockRows
            .filter((b) => b.blocked_id === userId)
            .map((b) => b.blocker_id)
        );
      }

      // Load notifications
      const { data: notifRows } = await supabase
        .from("notifications")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(30);

      if (notifRows) setNotifications(notifRows);

      // Load user's conversations
      const { data: memberships } = await supabase
        .from("conversation_members")
        .select("conversation_id")
        .eq("user_id", userId);

      const convIds = (memberships || []).map((m) => m.conversation_id);
      if (convIds.length > 0) {
        const { data: convRows } = await supabase
          .from("conversations")
          .select("*")
          .in("id", convIds)
          .order("created_at", { ascending: false });

        const { data: allMembers } = await supabase
          .from("conversation_members")
          .select("conversation_id, user_id")
          .in("conversation_id", convIds);

        const mapped: ConversationItem[] = (convRows || []).map((c) => {
          if (c.type === "group") {
            return {
              id: c.id,
              type: "group",
              name: c.name || "Untitled Group",
            };
          } else {
            const otherMember = (allMembers || []).find(
              (m) => m.conversation_id === c.id && m.user_id !== userId
            );
            const matchedUser = otherUsers.find(
              (u) => u.id === otherMember?.user_id
            );
            return {
              id: c.id,
              type: "direct",
              name: matchedUser?.display_name || "Direct Chat",
              otherUser: matchedUser,
            };
          }
        });
        setConversations(mapped);
      }
    } finally {
      setLoadingSession(false);
    }
  };

  // 3. Subscribe to Realtime Notifications & User Blocks
  useEffect(() => {
    if (!user) return;

    const userChannel = supabase
      .channel(`user-events-${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          const incoming = payload.new as NotificationItem;
          setNotifications((prev) =>
            prev.some((n) => n.id === incoming.id) ? prev : [incoming, ...prev]
          );
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "user_blocks",
        },
        async () => {
          const { data: blockRows } = await supabase
            .from("user_blocks")
            .select("blocker_id, blocked_id");
          if (blockRows) {
            setBlockedIds(
              blockRows
                .filter((b) => b.blocker_id === user.id)
                .map((b) => b.blocked_id)
            );
            setBlockedByIds(
              blockRows
                .filter((b) => b.blocked_id === user.id)
                .map((b) => b.blocker_id)
            );
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(userChannel);
    };
  }, [user]);

  // 4. Subscribe to Personal WebRTC Signaling Channel
  useEffect(() => {
    if (!user) return;

    const signalChannel = supabase.channel(`webrtc-${user.id}`);

    signalChannel
      .on("broadcast", { event: "call-offer" }, ({ payload }) => {
        if (blockedIds.includes(payload.fromId)) return;
        setIncomingCallData(payload);
        setIsVideoCall(payload.isVideo);
        setCallState("incoming");
      })
      .on("broadcast", { event: "call-answer" }, async ({ payload }) => {
        if (peerRef.current && payload.answer) {
          await peerRef.current.setRemoteDescription(
            new RTCSessionDescription(payload.answer)
          );
          setCallState("connected");
        }
      })
      .on("broadcast", { event: "ice-candidate" }, async ({ payload }) => {
        if (peerRef.current && payload.candidate) {
          try {
            await peerRef.current.addIceCandidate(
              new RTCIceCandidate(payload.candidate)
            );
          } catch {
            // Ignore late ICE candidates
          }
        }
      })
      .on("broadcast", { event: "call-end" }, () => {
        cleanupCall();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(signalChannel);
    };
  }, [user, blockedIds]);

  // 5. Start Outgoing Voice / Video Call
  const startCall = async (video: boolean) => {
    if (!user || !activeChat?.otherUser) return;
    const targetId = activeChat.otherUser.id;
    if (blockedIds.includes(targetId) || blockedByIds.includes(targetId)) {
      alert("Cannot place a call while this conversation is blocked.");
      return;
    }

    setIsVideoCall(video);
    setCallState("calling");

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video,
      });
      localStreamRef.current = stream;
      if (localVideoRef.current) localVideoRef.current.srcObject = stream;

      const pc = new RTCPeerConnection({
        iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
      });
      peerRef.current = pc;

      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      pc.ontrack = (event) => {
        if (remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = event.streams[0];
        }
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          supabase.channel(`webrtc-${targetId}`).send({
            type: "broadcast",
            event: "ice-candidate",
            payload: { candidate: event.candidate },
          });
        }
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      const callerName =
        myProfile?.display_name || user.user_metadata?.display_name || "User";

      await supabase.channel(`webrtc-${targetId}`).send({
        type: "broadcast",
        event: "call-offer",
        payload: {
          fromId: user.id,
          fromName: callerName,
          isVideo: video,
          offer,
        },
      });

      await supabase.from("notifications").insert({
        user_id: targetId,
        title: `Incoming ${video ? "Video" : "Voice"} Call`,
        body: `${callerName} tried to call you.`,
      });
    } catch {
      alert("Microphone or camera permission denied.");
      cleanupCall();
    }
  };

  // 6. Accept Incoming Call
  const acceptIncomingCall = async () => {
    if (!user || !incomingCallData) return;
    const { fromId, isVideo, offer } = incomingCallData;
    setCallState("connected");

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: isVideo,
      });
      localStreamRef.current = stream;
      if (localVideoRef.current) localVideoRef.current.srcObject = stream;

      const pc = new RTCPeerConnection({
        iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
      });
      peerRef.current = pc;

      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      pc.ontrack = (event) => {
        if (remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = event.streams[0];
        }
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          supabase.channel(`webrtc-${fromId}`).send({
            type: "broadcast",
            event: "ice-candidate",
            payload: { candidate: event.candidate },
          });
        }
      };

      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      await supabase.channel(`webrtc-${fromId}`).send({
        type: "broadcast",
        event: "call-answer",
        payload: { answer },
      });
    } catch {
      cleanupCall();
    }
  };

  const endCall = () => {
    const targetId =
      incomingCallData?.fromId || activeChat?.otherUser?.id || null;
    if (targetId) {
      supabase.channel(`webrtc-${targetId}`).send({
        type: "broadcast",
        event: "call-end",
        payload: {},
      });
    }
    cleanupCall();
  };

  const cleanupCall = () => {
    peerRef.current?.close();
    peerRef.current = null;
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    setCallState("idle");
    setIncomingCallData(null);
    setMicMuted(false);
    setCamOff(false);
  };

  const toggleMic = () => {
    if (!localStreamRef.current) return;
    localStreamRef.current.getAudioTracks().forEach((t) => {
      t.enabled = !t.enabled;
      setMicMuted(!t.enabled);
    });
  };

  const toggleCam = () => {
    if (!localStreamRef.current) return;
    localStreamRef.current.getVideoTracks().forEach((t) => {
      t.enabled = !t.enabled;
      setCamOff(!t.enabled);
    });
  };

  // 7. Block / Unblock a User
  const handleToggleBlock = async (targetUserId: string) => {
    if (!user) return;
    const currentlyBlocked = blockedIds.includes(targetUserId);

    if (currentlyBlocked) {
      setBlockedIds((prev) => prev.filter((id) => id !== targetUserId));
      await supabase
        .from("user_blocks")
        .delete()
        .eq("blocker_id", user.id)
        .eq("blocked_id", targetUserId);
    } else {
      setBlockedIds((prev) => [...prev, targetUserId]);
      await supabase
        .from("user_blocks")
        .insert({ blocker_id: user.id, blocked_id: targetUserId });
    }
  };

  // 8. Mark All Notifications as Read
  const handleMarkNotificationsRead = async () => {
    if (!user) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", user.id)
      .eq("is_read", false);
  };

  // 9. Open or Create a Direct Chat with a Person
  const openDirectChatWithUser = async (targetUser: ProfileUser) => {
    if (!user) return;
    setMessages([]);
    setTypingUser(null);

    const existing = conversations.find(
      (c) => c.type === "direct" && c.otherUser?.id === targetUser.id
    );
    if (existing) {
      selectConversation(existing);
      return;
    }

    const { data: newConv, error: convErr } = await supabase
      .from("conversations")
      .insert({ type: "direct", created_by: user.id })
      .select("id")
      .single();

    if (!convErr && newConv) {
      await supabase.from("conversation_members").insert([
        { conversation_id: newConv.id, user_id: user.id, role: "member" },
        { conversation_id: newConv.id, user_id: targetUser.id, role: "member" },
      ]);

      const createdItem: ConversationItem = {
        id: newConv.id,
        type: "direct",
        name: targetUser.display_name,
        otherUser: targetUser,
      };
      setConversations((prev) => [createdItem, ...prev]);
      selectConversation(createdItem);
      setActiveTab("chats");
    }
  };

  // 10. Select Conversation, Load Messages, Reactions & Receipts
  const selectConversation = async (conv: ConversationItem) => {
    if (!user) return;
    setActiveChat(conv);
    setMessages([]);
    setReactions([]);
    setReceipts([]);
    setTypingUser(null);

    const { data: msgHistory } = await supabase
      .from("messages")
      .select("*")
      .eq("conversation_id", conv.id)
      .order("created_at", { ascending: true });

    const loadedMsgs = msgHistory || [];
    setMessages(loadedMsgs);

    if (loadedMsgs.length > 0) {
      const msgIds = loadedMsgs.map((m) => m.id);

      const { data: reactionRows } = await supabase
        .from("message_reactions")
        .select("*")
        .in("message_id", msgIds);
      if (reactionRows) setReactions(reactionRows);

      const { data: receiptRows } = await supabase
        .from("message_receipts")
        .select("message_id, user_id")
        .in("message_id", msgIds);
      if (receiptRows) setReceipts(receiptRows);

      const unreadIncoming = loadedMsgs.filter(
        (m) =>
          m.sender_id !== user.id &&
          !(receiptRows || []).some(
            (r) => r.message_id === m.id && r.user_id === user.id
          )
      );

      if (unreadIncoming.length > 0) {
        const upsertRows = unreadIncoming.map((m) => ({
          message_id: m.id,
          user_id: user.id,
        }));
        await supabase
          .from("message_receipts")
          .upsert(upsertRows, { onConflict: "message_id,user_id" });
      }
    }
  };

  // 11. Create a New Group Chat
  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !groupName.trim() || selectedGroupMembers.length === 0) return;
    setCreatingGroup(true);

    const { data: newGroup, error: groupErr } = await supabase
      .from("conversations")
      .insert({
        type: "group",
        name: groupName.trim(),
        created_by: user.id,
      })
      .select("id, name")
      .single();

    if (!groupErr && newGroup) {
      const membersPayload = [
        { conversation_id: newGroup.id, user_id: user.id, role: "admin" },
        ...selectedGroupMembers.map((memberId) => ({
          conversation_id: newGroup.id,
          user_id: memberId,
          role: "member",
        })),
      ];

      await supabase.from("conversation_members").insert(membersPayload);

      const creatorName =
        myProfile?.display_name || user.user_metadata?.display_name || "Someone";
      await supabase.from("notifications").insert(
        selectedGroupMembers.map((memberId) => ({
          user_id: memberId,
          title: "Added to Group",
          body: `${creatorName} added you to "${newGroup.name}".`,
        }))
      );

      const groupItem: ConversationItem = {
        id: newGroup.id,
        type: "group",
        name: newGroup.name,
      };
      setConversations((prev) => [groupItem, ...prev]);
      selectConversation(groupItem);
      setActiveTab("chats");
      setShowGroupModal(false);
      setGroupName("");
      setSelectedGroupMembers([]);
    }
    setCreatingGroup(false);
  };

  // 12. Real-Time Subscription for Messages, Reactions, Receipts & Typing
  useEffect(() => {
    if (!activeChat?.id || !user) return;

    const channel = supabase
      .channel(`chat-${activeChat.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${activeChat.id}`,
        },
        async (payload) => {
          const incoming = payload.new as ChatMessage;
          setTypingUser(null);
          setMessages((prev) =>
            prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]
          );

          if (incoming.sender_id !== user.id) {
            await supabase
              .from("message_receipts")
              .upsert(
                { message_id: incoming.id, user_id: user.id },
                { onConflict: "message_id,user_id" }
              );
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "message_reactions",
        },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const added = payload.new as ReactionItem;
            setReactions((prev) =>
              prev.some((r) => r.id === added.id) ? prev : [...prev, added]
            );
          } else if (payload.eventType === "DELETE") {
            const removed = payload.old as { id: string };
            setReactions((prev) => prev.filter((r) => r.id !== removed.id));
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "message_receipts",
        },
        (payload) => {
          const added = payload.new as ReceiptItem;
          setReceipts((prev) =>
            prev.some(
              (r) =>
                r.message_id === added.message_id && r.user_id === added.user_id
            )
              ? prev
              : [...prev, added]
          );
        }
      )
      .on("broadcast", { event: "typing" }, ({ payload }) => {
        if (payload.userId !== user.id) {
          setTypingUser(payload.name);
          if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
          typingTimeoutRef.current = setTimeout(() => {
            setTypingUser(null);
          }, 2500);
        }
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [activeChat?.id, user]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, typingUser]);

  // 13. Broadcast Typing Indicator
  const handleComposerChange = (val: string) => {
    setNewMessage(val);
    if (!activeChat || !user) return;
    const senderName =
      myProfile?.display_name || user.user_metadata?.display_name || "Someone";

    supabase.channel(`chat-${activeChat.id}`).send({
      type: "broadcast",
      event: "typing",
      payload: { userId: user.id, name: senderName },
    });
  };

  // 14. Send Text Message + Notification
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || !activeChat || !user || sendingMsg) return;

    const targetId = activeChat.otherUser?.id;
    if (
      activeChat.type === "direct" &&
      targetId &&
      (blockedIds.includes(targetId) || blockedByIds.includes(targetId))
    ) {
      return;
    }

    const content = newMessage.trim();
    setNewMessage("");
    setSendingMsg(true);

    const { data: inserted, error: sendErr } = await supabase
      .from("messages")
      .insert({
        conversation_id: activeChat.id,
        sender_id: user.id,
        content,
        message_type: "text",
      })
      .select("*")
      .single();

    if (!sendErr && inserted) {
      setMessages((prev) =>
        prev.some((m) => m.id === inserted.id) ? prev : [...prev, inserted]
      );

      if (activeChat.type === "direct" && targetId) {
        const senderName =
          myProfile?.display_name ||
          user.user_metadata?.display_name ||
          "New message";
        await supabase.from("notifications").insert({
          user_id: targetId,
          title: `Message from ${senderName}`,
          body: content.slice(0, 80),
        });
      }
    }
    setSendingMsg(false);
  };

  // 15. Upload File / Image Attachment
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeChat || !user) return;
    setUploadingFile(true);

    const ext = file.name.split(".").pop() || "bin";
    const filePath = `${activeChat.id}/${Date.now()}-${Math.random()
      .toString(36)
      .slice(2)}.${ext}`;

    const { error: uploadErr } = await supabase.storage
      .from("chat-attachments")
      .upload(filePath, file);

    if (!uploadErr) {
      const { data: urlData } = supabase.storage
        .from("chat-attachments")
        .getPublicUrl(filePath);

      const isImage = file.type.startsWith("image/");
      const { data: inserted } = await supabase
        .from("messages")
        .insert({
          conversation_id: activeChat.id,
          sender_id: user.id,
          content: isImage ? "Sent an image" : file.name,
          message_type: isImage ? "image" : "file",
          attachment_url: urlData.publicUrl,
          attachment_name: file.name,
        })
        .select("*")
        .single();

      if (inserted) {
        setMessages((prev) =>
          prev.some((m) => m.id === inserted.id) ? prev : [...prev, inserted]
        );
      }
    }
    setUploadingFile(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  // 16. Toggle Emoji Reaction
  const handleToggleReaction = async (messageId: string, emoji: string) => {
    if (!user) return;
    const existing = reactions.find(
      (r) =>
        r.message_id === messageId && r.user_id === user.id && r.emoji === emoji
    );

    if (existing) {
      setReactions((prev) => prev.filter((r) => r.id !== existing.id));
      await supabase.from("message_reactions").delete().eq("id", existing.id);
    } else {
      const { data: inserted } = await supabase
        .from("message_reactions")
        .insert({ message_id: messageId, user_id: user.id, emoji })
        .select("*")
        .single();

      if (inserted) {
        setReactions((prev) =>
          prev.some((r) => r.id === inserted.id) ? prev : [...prev, inserted]
        );
      }
    }
  };

  // 17. Auth Handlers
  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setMessage("");
    setSubmitting(true);

    try {
      if (isSignUp) {
        const cleanDisplayName = displayName.trim();
        const cleanUsername = username.trim().toLowerCase().replace(/^@/, "");
        const cleanEmail = email.trim();

        if (!cleanDisplayName) {
          setError("Please enter your display name.");
          setSubmitting(false);
          return;
        }

        if (cleanUsername.length < 3 || !/^[a-z0-9._]+$/.test(cleanUsername)) {
          setError(
            "Username must be at least 3 characters (letters, numbers, dots, or underscores only)."
          );
          setSubmitting(false);
          return;
        }

        const { data: existingUser, error: checkError } = await supabase
          .from("users")
          .select("id")
          .ilike("username", cleanUsername)
          .maybeSingle();

        if (checkError) {
          setError(checkError.message);
          setSubmitting(false);
          return;
        }

        if (existingUser) {
          setError(`@${cleanUsername} is already taken. Choose another username.`);
          setSubmitting(false);
          return;
        }

        const { data: authData, error: signUpError } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: {
              display_name: cleanDisplayName,
              username: cleanUsername,
            },
          },
        });

        if (signUpError) {
          setError(signUpError.message);
          setSubmitting(false);
          return;
        }

        if (!authData.session) {
          setAwaitingOtp(true);
          setMessage(`We sent a verification code to ${cleanEmail}`);
        }
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (signInError) {
          if (signInError.message.toLowerCase().includes("email not confirmed")) {
            setAwaitingOtp(true);
            await supabase.auth.resend({ type: "signup", email: email.trim() });
            setMessage(
              `Email not verified yet. Enter the code sent to ${email.trim()}`
            );
          } else {
            setError(signInError.message);
          }
          setSubmitting(false);
          return;
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to fetch";
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setMessage("");
    setSubmitting(true);

    const { error: verifyError } = await supabase.auth.verifyOtp({
      email: email.trim(),
      token: otpCode.trim(),
      type: "signup",
    });

    if (verifyError) {
      setError(verifyError.message);
      setSubmitting(false);
      return;
    }

    setAwaitingOtp(false);
    setOtpCode("");
    setSubmitting(false);
  };

  const handleResendOtp = async () => {
    setError("");
    setMessage("");
    const { error: resendErr } = await supabase.auth.resend({
      type: "signup",
      email: email.trim(),
    });
    if (resendErr) {
      setError(resendErr.message);
    } else {
      setMessage(`New verification code sent to ${email.trim()}`);
    }
  };

  const handleSignOut = async () => {
    cleanupCall();
    await supabase.auth.signOut();
    setActiveChat(null);
    setMessages([]);
  };

  const getSenderName = (senderId: string) => {
    if (senderId === user?.id) return "You";
    const found = allUsers.find((u) => u.id === senderId);
    return found ? found.display_name : "Member";
  };

  const inputStyle =
    "w-full rounded-xl border border-gray-300 bg-white pl-10 pr-4 py-3 text-sm text-black placeholder:text-gray-400 focus:border-indigo-600 focus:outline-none [&:-webkit-autofill]:shadow-[inset_0_0_0_1000px_#ffffff] [&:-webkit-autofill]:[-webkit-text-fill-color:#000000]";

  if (loadingSession) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white text-black">
        <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
      </div>
    );
  }

  // =========================================================
  // SIGNED-IN VIEW: 3-PANEL CONNECTA HOME PAGE
  // =========================================================
  if (user) {
    const currentName =
      myProfile?.display_name || user.user_metadata?.display_name || "JADE";
    const currentUsername =
      myProfile?.username || user.user_metadata?.username || "member";

    const unreadCount = notifications.filter((n) => !n.is_read).length;

    const filteredUsers = allUsers.filter(
      (u) =>
        u.display_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        u.username.toLowerCase().includes(searchQuery.toLowerCase())
    );

    const filteredConversations = conversations.filter((c) =>
      (c.name || "").toLowerCase().includes(searchQuery.toLowerCase())
    );

    const activeOtherId = activeChat?.otherUser?.id;
    const isBlockedByMe = activeOtherId
      ? blockedIds.includes(activeOtherId)
      : false;
    const isBlockedByOther = activeOtherId
      ? blockedByIds.includes(activeOtherId)
      : false;
    const chatBlocked =
      activeChat?.type === "direct" && (isBlockedByMe || isBlockedByOther);

    return (
      <div className="h-screen w-screen flex bg-white text-black overflow-hidden relative">
        {/* LIVE CALL OVERLAY */}
        {callState !== "idle" && (
          <div className="fixed inset-0 z-50 bg-black/90 text-white flex flex-col items-center justify-center p-6">
            <div className="text-center mb-6">
              <div className="w-16 h-16 rounded-full bg-indigo-600 mx-auto flex items-center justify-center text-2xl font-bold mb-3">
                {(
                  incomingCallData?.fromName ||
                  activeChat?.otherUser?.display_name ||
                  "U"
                )
                  .charAt(0)
                  .toUpperCase()}
              </div>
              <h2 className="text-xl font-bold">
                {incomingCallData?.fromName ||
                  activeChat?.otherUser?.display_name}
              </h2>
              <p className="text-sm text-gray-300 mt-1">
                {callState === "calling" && "Calling..."}
                {callState === "incoming" &&
                  `Incoming ${isVideoCall ? "Video" : "Voice"} Call...`}
                {callState === "connected" && "Connected"}
              </p>
            </div>

            {isVideoCall && (
              <div className="relative w-full max-w-2xl aspect-video bg-zinc-900 rounded-2xl overflow-hidden mb-6 border border-zinc-700">
                <video
                  ref={remoteVideoRef}
                  autoPlay
                  playsInline
                  className="w-full h-full object-cover"
                />
                <video
                  ref={localVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-36 h-24 object-cover rounded-xl border border-white/20 absolute bottom-3 right-3 bg-black"
                />
              </div>
            )}

            <div className="flex items-center gap-4">
              {callState === "incoming" ? (
                <>
                  <button
                    onClick={acceptIncomingCall}
                    className="px-6 py-3 rounded-full bg-emerald-600 hover:bg-emerald-500 font-semibold flex items-center gap-2 cursor-pointer"
                  >
                    <Phone className="w-5 h-5" />
                    <span>Accept</span>
                  </button>
                  <button
                    onClick={endCall}
                    className="px-6 py-3 rounded-full bg-red-600 hover:bg-red-500 font-semibold flex items-center gap-2 cursor-pointer"
                  >
                    <PhoneOff className="w-5 h-5" />
                    <span>Decline</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    onClick={toggleMic}
                    className={`p-4 rounded-full cursor-pointer ${
                      micMuted ? "bg-red-600" : "bg-zinc-800 hover:bg-zinc-700"
                    }`}
                  >
                    {micMuted ? (
                      <MicOff className="w-5 h-5" />
                    ) : (
                      <Mic className="w-5 h-5" />
                    )}
                  </button>
                  {isVideoCall && (
                    <button
                      onClick={toggleCam}
                      className={`p-4 rounded-full cursor-pointer ${
                        camOff ? "bg-red-600" : "bg-zinc-800 hover:bg-zinc-700"
                      }`}
                    >
                      {camOff ? (
                        <VideoOff className="w-5 h-5" />
                      ) : (
                        <Video className="w-5 h-5" />
                      )}
                    </button>
                  )}
                  <button
                    onClick={endCall}
                    className="p-4 rounded-full bg-red-600 hover:bg-red-500 cursor-pointer"
                  >
                    <PhoneOff className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {/* CREATE GROUP MODAL */}
        {showGroupModal && (
          <div className="fixed inset-0 z-40 bg-black/40 flex items-center justify-center p-4">
            <div className="w-full max-w-md rounded-3xl bg-white border border-gray-200 p-6 shadow-xl">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-bold text-black">
                  Create Group Chat
                </h2>
                <button
                  onClick={() => setShowGroupModal(false)}
                  className="p-1.5 rounded-lg text-gray-400 hover:text-black cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleCreateGroup} className="space-y-4">
                <input
                  type="text"
                  placeholder="Group Name (e.g. Squad, Project Team)"
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  required
                  className="w-full rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-sm text-black placeholder:text-gray-400 focus:border-indigo-600 focus:outline-none"
                />

                <div className="max-h-48 overflow-y-auto border border-gray-200 rounded-xl divide-y divide-gray-100">
                  {allUsers.length === 0 ? (
                    <p className="p-4 text-xs text-gray-400 text-center">
                      No other users registered yet.
                    </p>
                  ) : (
                    allUsers.map((person) => {
                      const checked = selectedGroupMembers.includes(person.id);
                      return (
                        <button
                          type="button"
                          key={person.id}
                          onClick={() =>
                            setSelectedGroupMembers((prev) =>
                              checked
                                ? prev.filter((id) => id !== person.id)
                                : [...prev, person.id]
                            )
                          }
                          className="w-full flex items-center justify-between p-3 text-left hover:bg-gray-50 cursor-pointer"
                        >
                          <div>
                            <p className="text-sm font-semibold text-black">
                              {person.display_name}
                            </p>
                            <p className="text-xs text-gray-500">
                              @{person.username}
                            </p>
                          </div>
                          <div
                            className={`w-5 h-5 rounded-md flex items-center justify-center border ${
                              checked
                                ? "bg-indigo-600 border-indigo-600 text-white"
                                : "border-gray-300"
                            }`}
                          >
                            {checked && <Check className="w-3.5 h-3.5" />}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>

                <button
                  type="submit"
                  disabled={
                    creatingGroup ||
                    !groupName.trim() ||
                    selectedGroupMembers.length === 0
                  }
                  className="w-full rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-semibold py-2.5 text-sm transition cursor-pointer"
                >
                  {creatingGroup ? "Creating..." : "Create Group"}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* PANEL 1: Left Navigation Rail */}
        <div className="w-16 border-r border-gray-200 bg-gray-50 flex flex-col items-center justify-between py-4">
          <div className="flex flex-col items-center gap-4">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center shadow-sm">
              <Share2 className="w-5 h-5 text-white" />
            </div>

            <button
              onClick={() => setActiveTab("chats")}
              title="Chats & Groups"
              className={`p-2.5 rounded-xl transition cursor-pointer ${
                activeTab === "chats"
                  ? "bg-indigo-600 text-white"
                  : "text-gray-500 hover:bg-gray-200 hover:text-black"
              }`}
            >
              <MessageSquare className="w-5 h-5" />
            </button>

            <button
              onClick={() => setActiveTab("people")}
              title="People"
              className={`p-2.5 rounded-xl transition cursor-pointer ${
                activeTab === "people"
                  ? "bg-indigo-600 text-white"
                  : "text-gray-500 hover:bg-gray-200 hover:text-black"
              }`}
            >
              <Users className="w-5 h-5" />
            </button>

            <button
              onClick={() => {
                setActiveTab("notifications");
                handleMarkNotificationsRead();
              }}
              title="Notifications"
              className={`relative p-2.5 rounded-xl transition cursor-pointer ${
                activeTab === "notifications"
                  ? "bg-indigo-600 text-white"
                  : "text-gray-500 hover:bg-gray-200 hover:text-black"
              }`}
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-red-500" />
              )}
            </button>
          </div>

          <div className="flex flex-col items-center gap-3">
            <a
              href="/settings"
              title="Settings"
              className="p-2.5 rounded-xl text-gray-500 hover:bg-gray-200 hover:text-black transition"
            >
              <Settings className="w-5 h-5" />
            </a>
            <button
              onClick={handleSignOut}
              title="Sign Out"
              className="p-2.5 rounded-xl text-gray-500 hover:bg-red-50 hover:text-red-600 transition cursor-pointer"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* PANEL 2: Conversation, People & Notifications List */}
        <div className="w-80 border-r border-gray-200 bg-white flex flex-col">
          <div className="p-4 border-b border-gray-200">
            <div className="flex items-center justify-between mb-3">
              <h1 className="text-xl font-extrabold tracking-tight text-black">
                CONNECTA
              </h1>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setShowGroupModal(true)}
                  title="New Group"
                  className="p-1.5 rounded-lg bg-indigo-50 text-indigo-600 hover:bg-indigo-100 transition cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
                <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-600">
                  @{currentUsername}
                </span>
              </div>
            </div>

            {activeTab !== "notifications" && (
              <div className="relative">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search chats or @username..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-xl border border-gray-200 bg-gray-50 pl-9 pr-3 py-2 text-sm text-black placeholder:text-gray-400 focus:border-indigo-600 focus:bg-white focus:outline-none"
                />
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-gray-100">
            {activeTab === "notifications" ? (
              notifications.length === 0 ? (
                <div className="p-6 text-center text-sm text-gray-400">
                  No notifications yet.
                </div>
              ) : (
                notifications.map((notif) => (
                  <div key={notif.id} className="p-4 hover:bg-gray-50">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold text-black">
                        {notif.title}
                      </p>
                      <span className="text-[10px] text-gray-400">
                        {new Date(notif.created_at).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    <p className="text-xs text-gray-600 mt-1">{notif.body}</p>
                  </div>
                ))
              )
            ) : activeTab === "chats" ? (
              filteredConversations.length === 0 ? (
                <div className="p-6 text-center text-sm text-gray-400 space-y-2">
                  <p>No active chats yet.</p>
                  <button
                    onClick={() => setActiveTab("people")}
                    className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
                  >
                    Browse People to start chatting →
                  </button>
                </div>
              ) : (
                filteredConversations.map((conv) => {
                  const isSelected = activeChat?.id === conv.id;
                  return (
                    <button
                      key={conv.id}
                      onClick={() => selectConversation(conv)}
                      className={`w-full flex items-center gap-3 p-3.5 text-left transition cursor-pointer ${
                        isSelected ? "bg-indigo-50" : "hover:bg-gray-50"
                      }`}
                    >
                      <div
                        className={`w-10 h-10 rounded-full text-white font-bold flex items-center justify-center shrink-0 ${
                          conv.type === "group"
                            ? "bg-emerald-600"
                            : "bg-indigo-600"
                        }`}
                      >
                        {(conv.name || "C").charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-black truncate">
                          {conv.name}
                        </p>
                        <p className="text-xs text-gray-500 truncate">
                          {conv.type === "group"
                            ? "Group Chat"
                            : `@${conv.otherUser?.username || "direct"}`}
                        </p>
                      </div>
                    </button>
                  );
                })
              )
            ) : filteredUsers.length === 0 ? (
              <div className="p-6 text-center text-sm text-gray-400">
                No other users registered yet.
              </div>
            ) : (
              filteredUsers.map((person) => (
                <button
                  key={person.id}
                  onClick={() => openDirectChatWithUser(person)}
                  className="w-full flex items-center gap-3 p-3.5 text-left hover:bg-gray-50 transition cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-full bg-indigo-600 text-white font-bold flex items-center justify-center shrink-0">
                    {person.display_name.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-black truncate">
                      {person.display_name}
                    </p>
                    <p className="text-xs text-gray-500 truncate">
                      @{person.username}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="p-3.5 border-t border-gray-200 bg-gray-50 flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full bg-black text-white font-bold flex items-center justify-center text-sm shrink-0">
                {currentName.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-black truncate">
                  {currentName}
                </p>
                <p className="text-xs text-emerald-600 font-medium">● Online</p>
              </div>
            </div>
            <button
              onClick={handleSignOut}
              className="text-xs font-semibold text-gray-600 hover:text-red-600 px-2.5 py-1.5 rounded-lg hover:bg-gray-200 transition cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>

        {/* PANEL 3: Active Chat Window */}
        <div className="flex-1 flex flex-col bg-white">
          {activeChat ? (
            <>
              <div className="h-16 border-b border-gray-200 px-6 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-9 h-9 rounded-full text-white font-bold flex items-center justify-center ${
                      activeChat.type === "group"
                        ? "bg-emerald-600"
                        : "bg-indigo-600"
                    }`}
                  >
                    {(activeChat.name || "C").charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-black">
                      {activeChat.name}
                    </h2>
                    <p className="text-xs text-gray-500">
                      {typingUser ? (
                        <span className="text-indigo-600 font-medium">
                          {typingUser} is typing...
                        </span>
                      ) : activeChat.type === "group" ? (
                        "Group Conversation"
                      ) : (
                        `@${activeChat.otherUser?.username || "member"}`
                      )}
                    </p>
                  </div>
                </div>

                {activeChat.type === "direct" && activeChat.otherUser && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => startCall(false)}
                      title="Voice Call"
                      className="p-2 rounded-xl border border-gray-200 text-gray-600 hover:text-indigo-600 hover:border-indigo-200 transition cursor-pointer"
                    >
                      <Phone className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => startCall(true)}
                      title="Video Call"
                      className="p-2 rounded-xl border border-gray-200 text-gray-600 hover:text-indigo-600 hover:border-indigo-200 transition cursor-pointer"
                    >
                      <Video className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleToggleBlock(activeChat.otherUser!.id)}
                      title={isBlockedByMe ? "Unblock User" : "Block User"}
                      className={`p-2 rounded-xl border transition cursor-pointer ${
                        isBlockedByMe
                          ? "bg-red-50 border-red-300 text-red-600"
                          : "border-gray-200 text-gray-600 hover:text-red-600 hover:border-red-200"
                      }`}
                    >
                      <Ban className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              {/* Message Feed */}
              <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-gray-50/50">
                {messages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center text-gray-400">
                    <p className="text-sm">
                      Say hello in{" "}
                      <span className="font-semibold text-black">
                        {activeChat.name}
                      </span>
                      !
                    </p>
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isMine = msg.sender_id === user.id;
                    const msgReactions = reactions.filter(
                      (r) => r.message_id === msg.id
                    );
                    const isReadByOther = receipts.some(
                      (r) =>
                        r.message_id === msg.id && r.user_id !== msg.sender_id
                    );

                    return (
                      <div
                        key={msg.id}
                        className={`group flex flex-col ${
                          isMine ? "items-end" : "items-start"
                        }`}
                      >
                        <div
                          className={`max-w-md rounded-2xl px-4 py-2.5 text-sm ${
                            isMine
                              ? "bg-indigo-600 text-white"
                              : "bg-white border border-gray-200 text-black"
                          }`}
                        >
                          {activeChat.type === "group" && !isMine && (
                            <p className="text-[11px] font-bold text-indigo-600 mb-1">
                              {getSenderName(msg.sender_id)}
                            </p>
                          )}

                          {msg.attachment_url &&
                            (msg.message_type === "image" ? (
                              <a
                                href={msg.attachment_url}
                                target="_blank"
                                rel="noreferrer"
                              >
                                <img
                                  src={msg.attachment_url}
                                  alt={msg.attachment_name || "Attachment"}
                                  className="rounded-xl max-h-60 object-cover mb-1.5"
                                />
                              </a>
                            ) : (
                              <a
                                href={msg.attachment_url}
                                target="_blank"
                                rel="noreferrer"
                                className={`flex items-center gap-2 p-2.5 rounded-xl mb-1 text-xs font-medium underline ${
                                  isMine
                                    ? "bg-indigo-500 text-white"
                                    : "bg-gray-100 text-black"
                                }`}
                              >
                                <FileText className="w-4 h-4 shrink-0" />
                                <span className="truncate">
                                  {msg.attachment_name || msg.content}
                                </span>
                              </a>
                            ))}

                          {(!msg.attachment_url ||
                            msg.message_type !== "image") && <p>{msg.content}</p>}

                          <div
                            className={`flex items-center justify-end gap-1 text-[10px] mt-1 ${
                              isMine ? "text-indigo-200" : "text-gray-400"
                            }`}
                          >
                            <span>
                              {new Date(msg.created_at).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>
                            {isMine &&
                              (isReadByOther ? (
                                <CheckCheck className="w-3.5 h-3.5 text-emerald-300" />
                              ) : (
                                <Check className="w-3.5 h-3.5" />
                              ))}
                          </div>
                        </div>

                        {msgReactions.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {Array.from(
                              new Set(msgReactions.map((r) => r.emoji))
                            ).map((emoji) => {
                              const count = msgReactions.filter(
                                (r) => r.emoji === emoji
                              ).length;
                              const iReacted = msgReactions.some(
                                (r) =>
                                  r.emoji === emoji && r.user_id === user.id
                              );
                              return (
                                <button
                                  key={emoji}
                                  onClick={() =>
                                    handleToggleReaction(msg.id, emoji)
                                  }
                                  className={`text-xs px-2 py-0.5 rounded-full border transition cursor-pointer ${
                                    iReacted
                                      ? "bg-indigo-50 border-indigo-300 text-indigo-700"
                                      : "bg-white border-gray-200 text-gray-700"
                                  }`}
                                >
                                  {emoji} {count}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        <div className="opacity-0 group-hover:opacity-100 transition flex items-center gap-1 mt-1 bg-white border border-gray-200 rounded-full px-2 py-0.5 shadow-xs">
                          {QUICK_EMOJIS.map((emoji) => (
                            <button
                              key={emoji}
                              type="button"
                              onClick={() =>
                                handleToggleReaction(msg.id, emoji)
                              }
                              className="text-xs hover:scale-125 transition px-0.5 cursor-pointer"
                            >
                              {emoji}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Message Composer or Blocked Banner */}
              {chatBlocked ? (
                <div className="p-4 border-t border-gray-200 bg-red-50 text-red-700 text-xs font-medium flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>
                      {isBlockedByMe
                        ? "You blocked this user. Unblock them to send messages."
                        : "You cannot message this user."}
                    </span>
                  </div>
                  {isBlockedByMe && activeOtherId && (
                    <button
                      onClick={() => handleToggleBlock(activeOtherId)}
                      className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-semibold hover:bg-red-500 cursor-pointer"
                    >
                      Unblock
                    </button>
                  )}
                </div>
              ) : (
                <form
                  onSubmit={handleSendMessage}
                  className="p-4 border-t border-gray-200 bg-white flex items-center gap-2.5"
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingFile}
                    title="Attach Image or File"
                    className="p-2.5 rounded-xl border border-gray-300 text-gray-600 hover:text-indigo-600 hover:border-indigo-300 disabled:opacity-40 transition cursor-pointer"
                  >
                    {uploadingFile ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Paperclip className="w-4 h-4" />
                    )}
                  </button>

                  <input
                    type="text"
                    placeholder={`Message ${activeChat.name}...`}
                    value={newMessage}
                    onChange={(e) => handleComposerChange(e.target.value)}
                    className="flex-1 rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-sm text-black placeholder:text-gray-400 focus:border-indigo-600 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!newMessage.trim() || sendingMsg}
                    className="rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white px-4 py-2.5 text-sm font-semibold flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    <span>Send</span>
                  </button>
                </form>
              )}
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8">
              <div className="w-14 h-14 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-4">
                <Share2 className="w-7 h-7" />
              </div>
              <h2 className="text-xl font-bold text-black">
                Welcome to CONNECTA, {currentName}
              </h2>
              <p className="text-sm text-gray-500 mt-1 max-w-sm">
                Pick a chat, start a group with the + button, share files, or
                call anyone live. Connect beyond messages.
              </p>
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================
  // SIGNED-OUT VIEW: OTP VERIFICATION OR LOGIN / SIGNUP
  // =========================================================
  return (
    <div className="min-h-screen flex items-center justify-center bg-white text-black p-4">
      <div className="w-full max-w-md rounded-3xl border border-gray-200 bg-white p-8 shadow-sm">
        <div className="flex flex-col items-center text-center mb-6">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center shadow-sm">
              <Share2 className="w-5 h-5 text-white" />
            </div>
            <span className="text-2xl font-extrabold tracking-wide text-black">
              CONNECTA
            </span>
          </div>
          <p className="text-sm text-gray-500">Connect beyond messages.</p>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
            {error}
          </div>
        )}
        {message && (
          <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            {message}
          </div>
        )}

        {awaitingOtp ? (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div className="relative">
              <ShieldCheck className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                inputMode="numeric"
                maxLength={8}
                placeholder="Enter verification code"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
                required
                className={`${inputStyle} tracking-[0.25em] font-bold text-center`}
              />
            </div>

            <button
              type="submit"
              disabled={submitting || otpCode.length < 6}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-semibold py-3 text-sm transition cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <span>Verify & Enter CONNECTA</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            <div className="flex items-center justify-between pt-2 text-xs">
              <button
                type="button"
                onClick={handleResendOtp}
                className="flex items-center gap-1 font-semibold text-indigo-600 hover:text-indigo-500 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Resend OTP</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAwaitingOtp(false);
                  setError("");
                  setMessage("");
                }}
                className="font-semibold text-gray-500 hover:text-black cursor-pointer"
              >
                Change Email
              </button>
            </div>
          </form>
        ) : (
          <>
            <form onSubmit={handleAuthSubmit} className="space-y-3.5">
              {isSignUp && (
                <>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Display Name (e.g. JADE)"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      required
                      className={inputStyle}
                    />
                  </div>

                  <div className="relative">
                    <AtSign className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Unique username (e.g. emeraldjeremiah5)"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      required
                      className={inputStyle}
                    />
                  </div>
                </>
              )}

              <div className="relative">
                <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  placeholder="Email address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className={inputStyle}
                />
              </div>

              <div className="relative">
                <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  placeholder="Password (min 6 characters)"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                  className={inputStyle}
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-semibold py-3 text-sm transition shadow-sm cursor-pointer"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <span>{isSignUp ? "Send OTP & Continue" : "Sign In"}</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>

            <div className="mt-6 text-center">
              <button
                type="button"
                onClick={() => {
                  setIsSignUp(!isSignUp);
                  setError("");
                  setMessage("");
                }}
                className="text-sm font-semibold text-black hover:text-indigo-600 transition cursor-pointer"
              >
                {isSignUp
                  ? "Already have an account? Sign In"
                  : "New to CONNECTA? Create an account"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}