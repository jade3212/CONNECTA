"use client";

import React, { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { useChat } from "@/lib/chat";
import { useTheme } from "@/lib/theme";
import {
  X,
  ShieldAlert,
  Ban,
  Trash2,
  FileText,
  Copy,
  Share2,
  Check,
  QrCode,
} from "lucide-react";

export default function RightPanel({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const {
    activeConversation,
    messages,
    removeUserFromChat,
    setUserRelation,
  } = useChat();
  const { palette: p } = useTheme();

  const [busyAction, setBusyAction] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  if (!visible || !activeConversation) return null;

  const peer = activeConversation.peer;
  const rel = activeConversation.relationMode || null;
  const title = activeConversation.name || peer?.display_name || "Conversation";

  const sharedMedia = messages.filter(
    (m) => (m.message_type === "image" || m.message_type === "file") && m.attachment_url
  );

  const handleCopyPeerId = () => {
    if (!peer?.unique_id) return;
    navigator.clipboard.writeText(peer.unique_id);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 1800);
  };

  const handleSharePeerId = async () => {
    if (!peer) return;
    const shareText = `Connect with ${peer.display_name} (@${peer.username}) on CONNECTA — ID: ${peer.unique_id}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${peer.display_name} · CONNECTA ID`,
          text: shareText,
        });
        return;
      } catch {
        // user cancelled or share unsupported; fall back to clipboard
      }
    }
    navigator.clipboard.writeText(shareText);
    setStatusNote(`Copied share details for ${peer.unique_id}`);
  };

  const handleRemoveChat = async () => {
    setBusyAction(true);
    setStatusNote(null);
    const res = await removeUserFromChat(activeConversation.id);
    setBusyAction(false);
    if (res.error) {
      setStatusNote(res.error);
    } else {
      onClose();
    }
  };

  const handleToggleRestrict = async () => {
    if (!peer) return;
    setBusyAction(true);
    setStatusNote(null);
    const nextMode = rel === "restricted" ? null : "restricted";
    const res = await setUserRelation(peer.id, nextMode);
    setBusyAction(false);
    setStatusNote(
      res.error
        ? res.error
        : nextMode === "restricted"
          ? `${peer.display_name} is now restricted.`
          : `${peer.display_name} restriction removed.`
    );
  };

  const handleToggleBlock = async () => {
    if (!peer) return;
    setBusyAction(true);
    setStatusNote(null);
    const nextMode = rel === "blocked" ? null : "blocked";
    const res = await setUserRelation(peer.id, nextMode);
    setBusyAction(false);
    setStatusNote(
      res.error
        ? res.error
        : nextMode === "blocked"
          ? `${peer.display_name} is now blocked.`
          : `${peer.display_name} unblocked.`
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-md max-h-[88vh] overflow-y-auto rounded-3xl border ${p.border} ${p.cardElevated} p-5 space-y-5`}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold tracking-tight">User &amp; Chat Info</h3>
            <p className={`text-[11px] ${p.muted}`}>Details, QR pass, controls &amp; shared media</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`p-2 rounded-xl border ${p.border} ${p.hover} transition cursor-pointer`}
            aria-label="Close User Info"
          >
            <X size={15} />
          </button>
        </div>

        {/* Profile Identity Card */}
        <div className={`rounded-2xl border ${p.border} ${p.card} p-4 text-center`}>
          {peer?.avatar_url ? (
            <img
              src={peer.avatar_url}
              alt={title}
              className="mx-auto h-16 w-16 rounded-2xl object-cover border border-black/10 shadow-sm bg-white"
            />
          ) : (
            <div
              className="mx-auto h-16 w-16 rounded-2xl flex items-center justify-center text-base font-bold text-white shadow-sm"
              style={{ backgroundColor: peer?.avatar_color || "#2563eb" }}
            >
              {title.slice(0, 2).toUpperCase()}
            </div>
          )}

          <h4 className="mt-3 text-sm font-bold tracking-tight">{title}</h4>

          {peer && (
            <>
              <div className={`mt-3 space-y-2 text-left rounded-xl border ${p.border} ${p.subPanel} p-3 text-xs`}>
                <div className="flex items-center justify-between gap-2">
                  <span className={p.muted}>Username</span>
                  <span className="font-semibold truncate">@{peer.username}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className={p.muted}>CONNECTA ID</span>
                  <span className="font-mono font-bold truncate">{peer.unique_id}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className={p.muted}>Status</span>
                  <span className="truncate">{peer.status || "online"}</span>
                </div>
              </div>

              {/* Scannable QR Pass & Share ID */}
              <div className={`mt-3 rounded-2xl border ${p.border} ${p.subPanel} p-4 flex flex-col items-center space-y-3`}>
                <div className={`inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider ${p.muted}`}>
                  <QrCode size={12} />
                  <span>Scan to Connect</span>
                </div>

                <div className="rounded-2xl bg-white p-3 border border-zinc-200 shadow-xs">
                  <QRCodeSVG
                    value={`connecta://${peer.unique_id}`}
                    size={136}
                    level="M"
                    bgColor="#ffffff"
                    fgColor="#09090b"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2 w-full">
                  <button
                    type="button"
                    onClick={handleCopyPeerId}
                    className={`rounded-xl border ${p.border} ${p.card} ${p.hover} py-2 px-3 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer`}
                  >
                    {copiedId ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                    <span>{copiedId ? "Copied" : "Copy ID"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSharePeerId}
                    className={`rounded-xl ${p.accent} ${p.accentHover} py-2 px-3 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer`}
                  >
                    <Share2 size={13} />
                    <span>Share ID</span>
                  </button>
                </div>
              </div>
            </>
          )}

          {rel && (
            <span className="mt-3 inline-block rounded-full bg-amber-500/15 text-amber-500 border border-amber-500/30 px-2.5 py-0.5 text-[10px] font-semibold uppercase">
              {rel}
            </span>
          )}
        </div>

        {/* Chat Controls */}
        <div className={`rounded-2xl border ${p.border} ${p.card} p-4 space-y-2.5`}>
          <h4 className={`text-[11px] font-semibold uppercase tracking-wider ${p.muted}`}>
            Chat Controls
          </h4>

          {peer && (
            <>
              <button
                type="button"
                disabled={busyAction}
                onClick={handleToggleRestrict}
                className={`w-full rounded-xl border ${p.border} ${p.hover} py-2.5 px-3.5 text-xs font-medium flex items-center justify-between transition cursor-pointer`}
              >
                <span>{rel === "restricted" ? "Unrestrict User" : "Restrict User"}</span>
                <ShieldAlert size={14} className={p.muted} />
              </button>

              <button
                type="button"
                disabled={busyAction}
                onClick={handleToggleBlock}
                className="w-full rounded-xl border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 text-amber-500 py-2.5 px-3.5 text-xs font-semibold flex items-center justify-between transition cursor-pointer"
              >
                <span>{rel === "blocked" ? "Unblock User" : "Block User"}</span>
                <Ban size={14} />
              </button>
            </>
          )}

          <button
            type="button"
            disabled={busyAction}
            onClick={handleRemoveChat}
            className="w-full rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 py-2.5 px-3.5 text-xs font-semibold flex items-center justify-between transition cursor-pointer"
          >
            <span>{activeConversation.type === "group" ? "Leave Group" : "Remove from Chat"}</span>
            <Trash2 size={14} />
          </button>

          {statusNote && (
            <p className={`pt-1 text-xs font-medium ${p.muted}`}>{statusNote}</p>
          )}
        </div>

        {/* Group Members */}
        {activeConversation.type === "group" && (
          <div className={`rounded-2xl border ${p.border} ${p.card} p-4 space-y-2`}>
            <h4 className={`text-[11px] font-semibold uppercase tracking-wider ${p.muted}`}>
              Members ({activeConversation.members.length})
            </h4>
            <div className="space-y-1.5">
              {activeConversation.members.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-xl border ${p.border} ${p.subPanel} px-3 py-2 text-xs flex items-center justify-between`}
                >
                  <span className="truncate font-medium">{m.display_name}</span>
                  <span className={`font-mono text-[10px] ${p.muted}`}>{m.unique_id}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Shared Media */}
        <div className={`rounded-2xl border ${p.border} ${p.card} p-4 space-y-2`}>
          <h4 className={`text-[11px] font-semibold uppercase tracking-wider ${p.muted}`}>
            Shared Media ({sharedMedia.length})
          </h4>
          {sharedMedia.length === 0 ? (
            <p className={`text-xs ${p.muted}`}>No shared files yet.</p>
          ) : (
            <div className="space-y-1.5">
              {sharedMedia.map((item) => (
                <a
                  key={item.id}
                  href={item.attachment_url!}
                  target="_blank"
                  rel="noreferrer"
                  className={`flex items-center gap-2 rounded-xl border ${p.border} ${p.subPanel} ${p.hover} px-3 py-2 text-xs transition`}
                >
                  <FileText size={13} className="shrink-0" />
                  <span className="truncate">{item.attachment_name || "Attachment"}</span>
                </a>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}