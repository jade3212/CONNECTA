"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { getSingleInitial, getUserAvatarColor, useChat } from "@/lib/chat";
import { useTheme } from "@/lib/theme";
import {
  Settings,
  UserPlus,
  QrCode,
  Users,
  Search,
  MessageSquare,
} from "lucide-react";

export default function Sidebar({
  onOpenConnect,
  onOpenNewGroup,
}: {
  onOpenConnect: (tab: "search" | "scan" | "myqr") => void;
  onOpenNewGroup: () => void;
}) {
  const { profile } = useAuth();
  const { conversations, activeConvId, setActiveConvId, loadingChats } = useChat();
  const { palette: p, timePeriodLabel } = useTheme();

  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => {
      const label = (c.name || c.peer?.display_name || "").toLowerCase();
      const uid = (c.peer?.unique_id || "").toLowerCase();
      const uname = (c.peer?.username || "").toLowerCase();
      return label.includes(q) || uid.includes(q) || uname.includes(q);
    });
  }, [conversations, query]);

  if (!profile) return null;

  const myColor = getUserAvatarColor(profile.id, profile.avatar_color);
  const myInitial = getSingleInitial(profile.display_name || profile.username, "U");

  return (
    <aside
      className={`w-80 max-w-[85vw] shrink-0 border-r ${p.border} ${p.panel} flex flex-col h-full`}
    >
      {/* Top Brand Bar */}
      <div className={`px-4 pt-4 pb-3 border-b ${p.border} space-y-3`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
            <span className="text-sm font-bold tracking-tight truncate">CONNECTA</span>
            <span className={`text-xs ${p.muted}`}>· {timePeriodLabel}</span>
          </div>

          <Link
            href="/settings"
            className={`inline-flex items-center gap-1.5 rounded-xl border ${p.border} ${p.card} ${p.hover} px-2.5 py-1.5 text-xs font-semibold transition shrink-0`}
          >
            <Settings size={13} />
            <span>Profile &amp; Settings</span>
          </Link>
        </div>

        {/* Own Profile Card */}
        <Link
          href="/settings"
          className={`flex items-center justify-between gap-3 rounded-2xl border ${p.border} ${p.cardElevated} ${p.hover} p-3 transition`}
        >
          <div className="flex items-center gap-3 min-w-0">
            {profile.avatar_url ? (
              <img
                src={profile.avatar_url}
                alt={profile.display_name}
                className="h-10 w-10 rounded-xl object-cover shrink-0 border border-black/10 bg-white"
              />
            ) : (
              <div
                className="h-10 w-10 rounded-xl shrink-0 flex items-center justify-center text-sm font-bold text-white shadow-xs"
                style={{ backgroundColor: myColor }}
              >
                {myInitial}
              </div>
            )}
            <div className="min-w-0">
              <div className="text-sm font-bold truncate">{profile.display_name}</div>
              <div className={`text-[11px] font-mono truncate ${p.muted}`}>
                {profile.unique_id}
              </div>
            </div>
          </div>

          <span className={`text-[11px] font-medium shrink-0 ${p.muted}`}>Edit →</span>
        </Link>

        {/* Action Buttons */}
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => onOpenConnect("search")}
            className={`rounded-xl ${p.accent} ${p.accentHover} py-2 px-2 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer`}
          >
            <UserPlus size={13} />
            <span>+ Add ID</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenConnect("scan")}
            className={`rounded-xl border ${p.border} ${p.card} ${p.hover} py-2 px-2 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer`}
          >
            <QrCode size={13} />
            <span>Scan QR</span>
          </button>

          <button
            type="button"
            onClick={onOpenNewGroup}
            className={`rounded-xl border ${p.border} ${p.card} ${p.hover} py-2 px-2 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer`}
          >
            <Users size={13} />
            <span>+ Group</span>
          </button>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search
            size={14}
            className={`absolute left-3 top-1/2 -translate-y-1/2 ${p.muted}`}
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search chats or IDs..."
            className={`w-full rounded-xl border ${p.border} ${p.inputBg} ${p.inputText} pl-9 pr-3 py-2 text-xs outline-none transition`}
          />
        </div>
      </div>

      {/* Conversations List */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
        {loadingChats && filtered.length === 0 ? (
          <div className={`px-3 py-6 text-center text-xs ${p.muted}`}>Loading chats...</div>
        ) : filtered.length === 0 ? (
          <div className="px-4 py-10 text-center space-y-2">
            <MessageSquare size={18} className={`mx-auto ${p.muted}`} />
            <p className={`text-xs ${p.muted}`}>
              No conversations yet. Click <strong>+ Add ID</strong> to start chatting.
            </p>
          </div>
        ) : (
          filtered.map((conv) => {
            const isActive = conv.id === activeConvId;
            const title =
              conv.name || conv.peer?.display_name || conv.peer?.username || "Conversation";
            const subLabel =
              conv.type === "group"
                ? `${conv.members.length} members`
                : conv.peer?.unique_id || "";
            const avatarUrl = conv.type === "direct" ? conv.peer?.avatar_url : null;
            const color = getUserAvatarColor(
              conv.peer?.id || conv.id,
              conv.peer?.avatar_color
            );
            const initial = getSingleInitial(title, "C");

            return (
              <button
                key={conv.id}
                type="button"
                onClick={() => setActiveConvId(conv.id)}
                className={`w-full rounded-2xl border p-3 text-left flex items-center gap-3 transition cursor-pointer ${
                  isActive
                    ? `${p.border} ${p.cardElevated}`
                    : `border-transparent ${p.hover}`
                }`}
              >
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={title}
                    className="h-10 w-10 rounded-xl object-cover shrink-0 border border-black/10 bg-white"
                  />
                ) : (
                  <div
                    className="h-10 w-10 rounded-xl shrink-0 flex items-center justify-center text-sm font-bold text-white shadow-xs"
                    style={{ backgroundColor: color }}
                  >
                    {initial}
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold truncate">{title}</span>
                    {conv.relationMode && (
                      <span className="rounded-md bg-amber-500/15 text-amber-500 px-1.5 py-0.5 text-[9px] font-bold uppercase shrink-0">
                        {conv.relationMode}
                      </span>
                    )}
                  </div>
                  {subLabel && (
                    <div className={`text-[11px] font-mono truncate mt-0.5 ${p.muted}`}>
                      {subLabel}
                    </div>
                  )}
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}