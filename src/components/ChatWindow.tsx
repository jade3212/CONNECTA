"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth";
import {
  getSingleInitial,
  getUserAvatarColor,
  useChat,
} from "@/lib/chat";
import { useTheme } from "@/lib/theme";
import {
  ArrowLeft,
  CornerUpLeft,
  Info,
  Paperclip,
  Send,
  X,
} from "lucide-react";

export default function ChatWindow({
  onOpenUserInfo,
}: {
  onOpenUserInfo: () => void;
}) {
  const { profile } = useAuth();
  const {
    activeConversation,
    messages,
    replyTo,
    setActiveConvId,
    setReplyTo,
    sendTextMessage,
    sendAttachment,
  } = useChat();
  const { palette: p } = useTheme();

  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  if (!profile) return null;

  if (!activeConversation) {
    return (
      <main
        className={`flex-1 flex flex-col items-center justify-center p-6 text-center min-w-0 ${p.bg}`}
        style={{ backgroundImage: p.ambientGlow }}
      >
        <div
          className={`max-w-md w-full rounded-3xl border ${p.border} ${p.cardElevated} p-8 space-y-4`}
        >
          <div
            className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-[11px] font-semibold tracking-wide ${p.accentSoft}`}
          >
            <span>Ready to connect</span>
          </div>
          <h2 className="text-xl font-bold tracking-tight">CONNECTA</h2>
          <p className={`text-xs leading-relaxed ${p.muted}`}>
            Connect beyond messages. Share your ID{" "}
            <span className="font-mono font-semibold">{profile.unique_id}</span> or open{" "}
            <Link href="/settings" className="underline font-semibold">
              Profile &amp; Settings
            </Link>{" "}
            to view your QR pass and customize your profile.
          </p>
        </div>
      </main>
    );
  }

  const title =
    activeConversation.name ||
    activeConversation.peer?.display_name ||
    activeConversation.peer?.username ||
    "Conversation";
  const subtitle =
    activeConversation.type === "group"
      ? `${activeConversation.members.length} members`
      : `${activeConversation.peer?.unique_id ?? ""} · ${activeConversation.peer?.status ?? "online"}`;
  const avatarUrl =
    activeConversation.type === "direct"
      ? activeConversation.peer?.avatar_url
      : null;
  const avatarColor = getUserAvatarColor(
    activeConversation.peer?.id || activeConversation.id,
    activeConversation.peer?.avatar_color
  );
  const initial = getSingleInitial(title, "C");

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || sending) return;
    const draft = text;
    setSendError(null);
    setText("");
    setSending(true);
    const res = await sendTextMessage(draft);
    setSending(false);
    if (res.error) {
      setSendError(res.error);
      setText(draft);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSendError(null);
    setSending(true);
    const res = await sendAttachment(file, text);
    setSending(false);
    if (res.error) setSendError(res.error);
    else setText("");
    e.target.value = "";
  };

  return (
    <main
      className={`flex-1 flex flex-col min-w-0 ${p.bg}`}
      style={{ backgroundImage: p.ambientGlow }}
    >
      {/* Top Chat Header */}
      <header
        className={`h-16 px-3 sm:px-6 border-b ${p.border} ${p.glassHeader} flex items-center justify-between gap-2.5 shrink-0 z-10`}
      >
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setActiveConvId(null)}
            className={`md:hidden p-2 rounded-xl border ${p.border} ${p.card} ${p.hover} transition shrink-0 cursor-pointer`}
            aria-label="Back to chats"
          >
            <ArrowLeft size={16} />
          </button>

          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={title}
              className="h-10 w-10 rounded-2xl object-cover shrink-0 border border-black/10 shadow-xs bg-white"
            />
          ) : (
            <div
              className="h-10 w-10 rounded-2xl shrink-0 flex items-center justify-center text-sm font-bold text-white shadow-xs"
              style={{ backgroundColor: avatarColor }}
            >
              {initial}
            </div>
          )}

          <div className="min-w-0">
            <div className="text-sm font-bold tracking-tight truncate">{title}</div>
            <div className={`text-[11px] font-mono truncate ${p.muted}`}>{subtitle}</div>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenUserInfo}
          className={`inline-flex items-center gap-1.5 rounded-xl border ${p.border} ${p.card} ${p.hover} px-3.5 py-2 text-xs font-semibold transition shrink-0 cursor-pointer`}
        >
          <Info size={14} />
          <span>Info</span>
        </button>
      </header>

      {/* Messages Stream */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-3 min-h-0">
        {messages.length === 0 ? (
          <div className="h-full flex items-center justify-center">
            <div
              className={`rounded-2xl border ${p.border} ${p.cardElevated} px-5 py-3.5 text-xs ${p.muted}`}
            >
              No messages yet. Say hello to <strong className={p.text}>{title}</strong>.
            </div>
          </div>
        ) : (
          messages.map((m) => {
            const mine = m.sender_id === profile.id;
            const sender = activeConversation.members.find((u) => u.id === m.sender_id);
            const quoted = m.reply_to_id
              ? messages.find((item) => item.id === m.reply_to_id)
              : null;

            return (
              <div
                key={m.id}
                className={`group flex flex-col ${mine ? "items-end" : "items-start"}`}
              >
                {!mine && activeConversation.type === "group" && (
                  <span className={`text-[10px] mb-1 px-1.5 font-medium ${p.muted}`}>
                    {sender?.display_name ?? "Member"}
                  </span>
                )}

                <div
                  className={`max-w-[78%] sm:max-w-[68%] rounded-2xl px-4 py-2.5 text-sm shadow-xs transition-all duration-150 ${
                    mine ? p.bubbleSelf : p.bubblePeer
                  }`}
                >
                  {quoted && (
                    <div className="mb-1.5 rounded-lg bg-black/10 px-2.5 py-1 text-[11px] opacity-80 border-l-2 border-current truncate">
                      {quoted.content}
                    </div>
                  )}

                  {m.message_type === "image" && m.attachment_url && (
                    <a href={m.attachment_url} target="_blank" rel="noreferrer">
                      <img
                        src={m.attachment_url}
                        alt={m.attachment_name || "Attachment"}
                        className="mb-2 max-h-60 rounded-xl object-cover shadow-xs"
                      />
                    </a>
                  )}

                  {m.message_type === "file" && m.attachment_url && (
                    <a
                      href={m.attachment_url}
                      target="_blank"
                      rel="noreferrer"
                      className="mb-1.5 block underline text-xs font-medium"
                    >
                      Download: {m.attachment_name || "File"}
                    </a>
                  )}

                  <p className="whitespace-pre-wrap break-words leading-relaxed">{m.content}</p>

                  <div className="mt-1 flex items-center justify-end gap-2 text-[10px] opacity-65">
                    <button
                      type="button"
                      onClick={() => setReplyTo(m)}
                      className="inline-flex items-center gap-0.5 opacity-0 group-hover:opacity-100 hover:underline transition cursor-pointer"
                    >
                      <CornerUpLeft size={10} />
                      Reply
                    </button>
                    <span>
                      {new Date(m.created_at).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      {sendError && (
        <div className="px-5 py-1.5 text-xs text-rose-500 font-medium">{sendError}</div>
      )}

      {replyTo && (
        <div
          className={`mx-4 mb-1 rounded-2xl border ${p.border} ${p.card} px-4 py-2 flex items-center justify-between text-xs`}
        >
          <span className="truncate">
            Replying to: <strong>{replyTo.content}</strong>
          </span>
          <button
            type="button"
            onClick={() => setReplyTo(null)}
            className={`${p.muted} hover:opacity-100 ml-3 cursor-pointer`}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Message Composer */}
      <div className="p-3 sm:p-4 shrink-0">
        <form
          onSubmit={handleSend}
          className={`rounded-2xl border ${p.border} ${p.cardElevated} p-2 flex items-center gap-2`}
        >
          <label
            title="Attach image or file"
            className={`inline-flex items-center gap-1.5 rounded-xl border ${p.border} ${p.card} ${p.hover} px-3 py-2 text-xs font-semibold transition shrink-0 cursor-pointer`}
          >
            <Paperclip size={14} />
            <span className="hidden sm:inline">+ File</span>
            <input type="file" onChange={handleFileChange} className="hidden" />
          </label>

          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Write a message..."
            className={`flex-1 min-w-0 bg-transparent ${p.inputText} px-2.5 py-2 text-sm outline-none`}
          />

          <button
            type="submit"
            disabled={!text.trim() || sending}
            className={`inline-flex items-center gap-1.5 rounded-xl ${p.accent} ${p.accentHover} disabled:opacity-40 px-4 py-2 text-xs font-semibold transition shrink-0 cursor-pointer`}
          >
            <Send size={13} />
            <span>{sending ? "..." : "Send"}</span>
          </button>
        </form>
      </div>
    </main>
  );
}