"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { supabase, isSupabaseConfigured } from "./supabase";
import { useAuth, UserProfile } from "./auth";

export interface ChatMessage {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  message_type: "text" | "image" | "file";
  attachment_url: string | null;
  attachment_name: string | null;
  reply_to_id: string | null;
  created_at: string;
}

export interface ConversationItem {
  id: string;
  type: "direct" | "group";
  name: string | null;
  created_at: string;
  members: UserProfile[];
  peer?: UserProfile;
  relationMode?: "restricted" | "blocked" | null;
}

const AVATAR_SWATCHES = [
  "#2563eb",
  "#0d9488",
  "#4f46e5",
  "#db2777",
  "#d97706",
  "#059669",
  "#7c3aed",
  "#e11d48",
];

export function getUserAvatarColor(userId?: string | null, storedColor?: string | null): string {
  if (storedColor && storedColor.trim() && storedColor !== "#2563eb") {
    return storedColor;
  }
  const seed = userId || "connecta";
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_SWATCHES[hash % AVATAR_SWATCHES.length];
}

export function getSingleInitial(label?: string | null, fallback = "C"): string {
  const clean = (label || "").trim();
  if (!clean) return fallback;
  return clean.charAt(0).toUpperCase();
}

interface ChatContextValue {
  conversations: ConversationItem[];
  activeConvId: string | null;
  activeConversation: ConversationItem | null;
  messages: ChatMessage[];
  replyTo: ChatMessage | null;
  loadingChats: boolean;
  setActiveConvId: (id: string | null) => void;
  setReplyTo: (msg: ChatMessage | null) => void;
  fetchConversations: () => Promise<void>;
  searchUserById: (query: string) => Promise<UserProfile | null>;
  startDirectChat: (targetUserId: string) => Promise<{ error?: string }>;
  createGroupChat: (name: string, memberIds: string[]) => Promise<{ error?: string }>;
  removeUserFromChat: (conversationId: string) => Promise<{ error?: string }>;
  setUserRelation: (
    targetUserId: string,
    mode: "restricted" | "blocked" | null
  ) => Promise<{ error?: string }>;
  sendTextMessage: (content: string) => Promise<{ error?: string }>;
  sendAttachment: (file: File, caption?: string) => Promise<{ error?: string }>;
}

const ChatContext = createContext<ChatContextValue | undefined>(undefined);

export function ChatProvider({ children }: { children: React.ReactNode }) {
  const { profile } = useAuth();
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [loadingChats, setLoadingChats] = useState(false);

  const fetchConversations = useCallback(async () => {
    if (!profile || !isSupabaseConfigured) {
      setConversations([]);
      return;
    }
    setLoadingChats(true);

    const { data: myMemberships, error: memErr } = await supabase
      .from("conversation_members")
      .select("conversation_id")
      .eq("user_id", profile.id);

    if (memErr) {
      console.error("Failed to fetch conversation_members:", memErr.message);
      setLoadingChats(false);
      return;
    }

    if (!myMemberships || myMemberships.length === 0) {
      setConversations([]);
      setLoadingChats(false);
      return;
    }

    const convIds = Array.from(new Set(myMemberships.map((m) => m.conversation_id)));

    const { data: convRows } = await supabase
      .from("conversations")
      .select("id, type, name, created_at")
      .in("id", convIds)
      .order("created_at", { ascending: false });

    const { data: allMembers } = await supabase
      .from("conversation_members")
      .select("conversation_id, user_id")
      .in("conversation_id", convIds);

    const userIds = Array.from(
      new Set([profile.id, ...(allMembers || []).map((m) => m.user_id)])
    );

    const { data: userRows } = await supabase
      .from("users")
      .select("id, email, display_name, username, unique_id, avatar_url, avatar_color, status")
      .in("id", userIds);

    const { data: blockRows } = await supabase
      .from("user_blocks")
      .select("target_id, mode")
      .eq("blocker_id", profile.id);

    const relationMap = new Map<string, "restricted" | "blocked">();
    (blockRows || []).forEach((b) => {
      if (b.mode === "restricted" || b.mode === "blocked") {
        relationMap.set(b.target_id, b.mode);
      }
    });

    const userMap = new Map<string, UserProfile>();
    (userRows || []).forEach((u) => {
      const typed = u as UserProfile;
      userMap.set(typed.id, {
        ...typed,
        avatar_color: getUserAvatarColor(typed.id, typed.avatar_color),
      });
    });

    const groupedMembers = new Map<string, UserProfile[]>();
    (allMembers || []).forEach((m) => {
      const u = userMap.get(m.user_id);
      if (!u) return;
      const list = groupedMembers.get(m.conversation_id) || [];
      if (!list.some((item) => item.id === u.id)) list.push(u);
      groupedMembers.set(m.conversation_id, list);
    });

    const seenDirectPeers = new Set<string>();
    const items: ConversationItem[] = [];

    for (const c of convRows || []) {
      const members = groupedMembers.get(c.id) || [];
      const peer =
        c.type === "direct"
          ? members.find((m) => m.id !== profile.id) || profile
          : undefined;

      if (c.type === "direct" && peer) {
        if (seenDirectPeers.has(peer.id)) continue;
        seenDirectPeers.add(peer.id);
      }

      items.push({
        id: c.id,
        type: c.type as "direct" | "group",
        name: c.name,
        created_at: c.created_at,
        members,
        peer,
        relationMode: peer ? relationMap.get(peer.id) || null : null,
      });
    }

    setConversations(items);
    setLoadingChats(false);
  }, [profile]);

  const fetchMessages = useCallback(async (conversationId: string) => {
    if (!isSupabaseConfigured) return;
    const { data } = await supabase
      .from("messages")
      .select("id, conversation_id, sender_id, content, message_type, attachment_url, attachment_name, reply_to_id, created_at")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: true });

    setMessages((data || []) as ChatMessage[]);
  }, []);

  useEffect(() => {
    fetchConversations();
  }, [fetchConversations]);

  // Listen in real time when any user updates their profile photo, name, or status
  useEffect(() => {
    if (!profile || !isSupabaseConfigured) return;

    const profileChannel = supabase
      .channel(`users-sync:${profile.id}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "users",
        },
        (payload) => {
          const updatedRaw = payload.new as UserProfile;
          const updated: UserProfile = {
            ...updatedRaw,
            avatar_color: getUserAvatarColor(updatedRaw.id, updatedRaw.avatar_color),
          };

          setConversations((prev) =>
            prev.map((conv) => {
              const nextMembers = conv.members.map((m) =>
                m.id === updated.id ? { ...m, ...updated } : m
              );
              const nextPeer =
                conv.peer && conv.peer.id === updated.id
                  ? { ...conv.peer, ...updated }
                  : conv.peer;
              return {
                ...conv,
                members: nextMembers,
                peer: nextPeer,
              };
            })
          );
        }
      )
      .subscribe();

    const handleFocus = () => {
      fetchConversations();
    };
    window.addEventListener("focus", handleFocus);

    return () => {
      supabase.removeChannel(profileChannel);
      window.removeEventListener("focus", handleFocus);
    };
  }, [profile, fetchConversations]);

  useEffect(() => {
    if (!activeConvId) {
      setMessages([]);
      setReplyTo(null);
      return;
    }
    fetchMessages(activeConvId);

    const channel = supabase
      .channel(`messages:${activeConvId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${activeConvId}`,
        },
        (payload) => {
          const incoming = payload.new as ChatMessage;
          setMessages((prev) => {
            if (prev.some((m) => m.id === incoming.id)) return prev;
            return [...prev, incoming];
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [activeConvId, fetchMessages]);

  const searchUserById = async (query: string): Promise<UserProfile | null> => {
    const cleaned = query.trim();
    if (!cleaned) return null;

    const { data, error } = await supabase.rpc("find_user_by_unique_id", {
      search_query: cleaned,
    });

    if (error || !data || !Array.isArray(data) || data.length === 0) {
      return null;
    }
    const row = data[0] as UserProfile;
    return {
      ...row,
      avatar_color: getUserAvatarColor(row.id, row.avatar_color),
    };
  };

  const startDirectChat = async (targetUserId: string): Promise<{ error?: string }> => {
    if (!profile) return { error: "Not signed in." };
    if (targetUserId === profile.id) {
      return { error: "You cannot add your own CONNECTA ID." };
    }

    const alreadyInList = conversations.some(
      (c) => c.type === "direct" && c.peer?.id === targetUserId
    );
    if (alreadyInList) {
      return { error: "User exists already" };
    }

    const { data, error } = await supabase.rpc("start_direct_conversation", {
      target_user_id: targetUserId,
    });

    if (error) {
      if (error.message.toLowerCase().includes("exists")) {
        return { error: "User exists already" };
      }
      return { error: error.message };
    }

    const convId = String(data);
    await fetchConversations();
    setActiveConvId(convId);
    return {};
  };

  const createGroupChat = async (
    name: string,
    memberIds: string[]
  ): Promise<{ error?: string }> => {
    if (!profile) return { error: "Not signed in." };
    const cleanName = name.trim();
    if (!cleanName) return { error: "Enter a group name." };

    const uniqueMembers = Array.from(new Set([profile.id, ...memberIds]));

    const { data: conv, error: convErr } = await supabase
      .from("conversations")
      .insert({ type: "group", name: cleanName, created_by: profile.id })
      .select("id")
      .single();

    if (convErr || !conv) {
      return { error: convErr?.message || "Failed to create group." };
    }

    const { error: memErr } = await supabase.from("conversation_members").insert(
      uniqueMembers.map((uid) => ({
        conversation_id: conv.id,
        user_id: uid,
      }))
    );

    if (memErr) {
      return { error: memErr.message };
    }

    await fetchConversations();
    setActiveConvId(conv.id);
    return {};
  };

  const removeUserFromChat = async (conversationId: string): Promise<{ error?: string }> => {
    if (!profile) return { error: "Not signed in." };

    const { error } = await supabase.rpc("remove_from_conversation", {
      conv_id: conversationId,
    });

    if (error) {
      return { error: error.message };
    }

    setConversations((prev) => prev.filter((c) => c.id !== conversationId));
    if (activeConvId === conversationId) {
      setActiveConvId(null);
    }
    await fetchConversations();
    return {};
  };

  const setUserRelation = async (
    targetUserId: string,
    mode: "restricted" | "blocked" | null
  ): Promise<{ error?: string }> => {
    if (!profile) return { error: "Not signed in." };
    if (targetUserId === profile.id) return { error: "Cannot change relation for yourself." };

    if (mode === null) {
      const { error } = await supabase
        .from("user_blocks")
        .delete()
        .eq("blocker_id", profile.id)
        .eq("target_id", targetUserId);
      if (error) return { error: error.message };
    } else {
      const { error } = await supabase
        .from("user_blocks")
        .upsert(
          {
            blocker_id: profile.id,
            target_id: targetUserId,
            mode,
          },
          { onConflict: "blocker_id,target_id" }
        );
      if (error) return { error: error.message };
    }

    await fetchConversations();
    return {};
  };

  const sendTextMessage = async (content: string): Promise<{ error?: string }> => {
    if (!profile || !activeConvId) return { error: "No active conversation." };
    const clean = content.trim();
    if (!clean) return {};

    if (activeConversation?.relationMode === "blocked") {
      return { error: "Unblock this user before sending messages." };
    }

    const { data, error } = await supabase
      .from("messages")
      .insert({
        conversation_id: activeConvId,
        sender_id: profile.id,
        content: clean,
        message_type: "text",
        reply_to_id: replyTo?.id || null,
      })
      .select("id, conversation_id, sender_id, content, message_type, attachment_url, attachment_name, reply_to_id, created_at")
      .single();

    if (error) return { error: error.message };

    if (data) {
      setMessages((prev) =>
        prev.some((m) => m.id === data.id) ? prev : [...prev, data as ChatMessage]
      );
    }
    setReplyTo(null);
    return {};
  };

  const sendAttachment = async (
    file: File,
    caption?: string
  ): Promise<{ error?: string }> => {
    if (!profile || !activeConvId) return { error: "No active conversation." };

    if (activeConversation?.relationMode === "blocked") {
      return { error: "Unblock this user before sending attachments." };
    }

    const ext = file.name.split(".").pop() || "bin";
    const path = `${activeConvId}/${profile.id}_${Date.now()}.${ext}`;

    const { error: upErr } = await supabase.storage
      .from("attachments")
      .upload(path, file, { upsert: false });

    if (upErr) return { error: upErr.message };

    const { data: pub } = supabase.storage.from("attachments").getPublicUrl(path);
    const isImage = file.type.startsWith("image/");

    const { data, error } = await supabase
      .from("messages")
      .insert({
        conversation_id: activeConvId,
        sender_id: profile.id,
        content: caption?.trim() || file.name,
        message_type: isImage ? "image" : "file",
        attachment_url: pub.publicUrl,
        attachment_name: file.name,
        reply_to_id: replyTo?.id || null,
      })
      .select("id, conversation_id, sender_id, content, message_type, attachment_url, attachment_name, reply_to_id, created_at")
      .single();

    if (error) return { error: error.message };

    if (data) {
      setMessages((prev) =>
        prev.some((m) => m.id === data.id) ? prev : [...prev, data as ChatMessage]
      );
    }
    setReplyTo(null);
    return {};
  };

  const activeConversation =
    conversations.find((c) => c.id === activeConvId) || null;

  return (
    <ChatContext.Provider
      value={{
        conversations,
        activeConvId,
        activeConversation,
        messages,
        replyTo,
        loadingChats,
        setActiveConvId,
        setReplyTo,
        fetchConversations,
        searchUserById,
        startDirectChat,
        createGroupChat,
        removeUserFromChat,
        setUserRelation,
        sendTextMessage,
        sendAttachment,
      }}
    >
      {children}
    </ChatContext.Provider>
  );
}

export function useChat() {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error("useChat must be used inside ChatProvider");
  return ctx;
}