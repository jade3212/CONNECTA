'use client';

import { useState } from 'react';
import { Conversation, UserProfile } from '@/lib/types';
import { Logo } from '@/components/Logo';
import {
  MessageSquare, Users, Archive, Star, Settings, LogOut,
  Search, Plus, Sun, Moon, BellOff
} from 'lucide-react';

interface SidebarProps {
  currentUser: UserProfile;
  conversations: Conversation[];
  activeConversationId: string | null;
  dark: boolean;
  onToggleTheme: () => void;
  onSelectConversation: (id: string) => void;
  onOpenNewChat: () => void;
  onOpenSettings: () => void;
  onLogout: () => void;
}

export function Sidebar({
  currentUser,
  conversations,
  activeConversationId,
  dark,
  onToggleTheme,
  onSelectConversation,
  onOpenNewChat,
  onOpenSettings,
  onLogout,
}: SidebarProps) {
  const [activeTab, setActiveTab] = useState<'All Chats' | 'Groups' | 'Starred' | 'Archived'>('All Chats');
  const [search, setSearch] = useState('');

  const navItems: Array<{ label: 'All Chats' | 'Groups' | 'Starred' | 'Archived'; icon: typeof MessageSquare }> = [
    { label: 'All Chats', icon: MessageSquare },
    { label: 'Groups', icon: Users },
    { label: 'Starred', icon: Star },
    { label: 'Archived', icon: Archive },
  ];

  const getChatMeta = (conv: Conversation) => {
    const myMember = conv.members?.find((m) => m.user_id === currentUser.id);
    if (conv.type === 'group') {
      return {
        title: conv.name || 'Unnamed Group',
        subtitle: conv.last_message?.content || `${conv.members?.length || 0} members`,
        online: false,
        isMuted: myMember?.is_muted || false,
        isArchived: myMember?.is_archived || false,
      };
    }
    const other = conv.members?.find((m) => m.user_id !== currentUser.id)?.users;
    const isOnline = other?.last_seen
      ? Date.now() - new Date(other.last_seen).getTime() < 2 * 60 * 1000
      : false;
    return {
      title: other?.display_name || 'Unknown User',
      subtitle: conv.last_message?.content || `@${other?.username || 'user'}`,
      online: isOnline,
      isMuted: myMember?.is_muted || false,
      isArchived: myMember?.is_archived || false,
    };
  };

  const filteredConversations = conversations.filter((conv) => {
    const meta = getChatMeta(conv);
    if (activeTab === 'Archived' && !meta.isArchived) return false;
    if (activeTab !== 'Archived' && meta.isArchived) return false;
    if (activeTab === 'Groups' && conv.type !== 'group') return false;
    if (search.trim() && !meta.title.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  return (
    <aside className="w-full md:w-80 h-full bg-[var(--bg-sidebar)] border-r border-[var(--border-color)] flex flex-col shrink-0">
      <div className="p-4 flex items-center justify-between border-b border-[var(--border-color)]">
        <Logo size={28} />
        <div className="flex items-center gap-1">
          <button
            onClick={onToggleTheme}
            className="p-2 rounded-lg hover:bg-[var(--bg-main)] text-[var(--text-secondary)] cursor-pointer"
            title="Switch Theme"
          >
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button
            onClick={onOpenNewChat}
            className="p-2 rounded-lg bg-[var(--accent)] text-white hover:opacity-90 cursor-pointer"
            title="New Chat or Group"
          >
            <Plus size={18} />
          </button>
        </div>
      </div>

      <div className="p-3">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-3 text-[var(--text-secondary)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search conversations..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-[var(--bg-main)] border border-[var(--border-color)] text-sm focus:outline-none focus:border-[var(--accent)]"
          />
        </div>
      </div>

      <div className="px-3 flex gap-1 overflow-x-auto pb-2 border-b border-[var(--border-color)]">
        {navItems.map(({ label, icon: Icon }) => (
          <button
            key={label}
            onClick={() => setActiveTab(label)}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
              activeTab === label
                ? 'bg-[var(--accent)] text-white'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-main)]'
            }`}
          >
            <Icon size={14} />
            {label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {filteredConversations.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-4 text-sm text-[var(--text-secondary)]">
            <p>No chats in {activeTab}.</p>
            <button
              onClick={onOpenNewChat}
              className="mt-2 text-xs text-[var(--accent)] font-semibold hover:underline cursor-pointer"
            >
              + Start a new chat
            </button>
          </div>
        ) : (
          filteredConversations.map((conv) => {
            const meta = getChatMeta(conv);
            const active = conv.id === activeConversationId;
            return (
              <button
                key={conv.id}
                onClick={() => onSelectConversation(conv.id)}
                className={`w-full p-3 rounded-xl flex items-center gap-3 text-left transition cursor-pointer ${
                  active ? 'bg-[var(--accent)]/15 border border-[var(--accent)]/30' : 'hover:bg-[var(--bg-main)]'
                }`}
              >
                <div className="relative shrink-0">
                  <div className="w-11 h-11 rounded-full bg-[var(--accent)]/20 text-[var(--accent)] font-bold flex items-center justify-center uppercase">
                    {meta.title[0]}
                  </div>
                  {meta.online && (
                    <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-400 border-2 border-[var(--bg-sidebar)]" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1">
                    <p className="text-sm font-semibold truncate">{meta.title}</p>
                    {meta.isMuted && <BellOff size={13} className="text-[var(--text-secondary)] shrink-0" />}
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">{meta.subtitle}</p>
                </div>
              </button>
            );
          })
        )}
      </div>

      <div className="p-3 border-t border-[var(--border-color)] flex items-center justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-full bg-[var(--accent)] text-white font-bold text-xs flex items-center justify-center uppercase shrink-0">
            {currentUser.display_name[0]}
          </div>
          <div className="truncate text-xs">
            <p className="font-semibold truncate">{currentUser.display_name}</p>
            <p className="text-emerald-400">@{currentUser.username}</p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={onOpenSettings}
            className="p-2 rounded-lg hover:bg-[var(--bg-main)] text-[var(--text-secondary)] cursor-pointer"
            title="Settings