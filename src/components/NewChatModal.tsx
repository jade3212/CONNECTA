'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { UserProfile } from '@/lib/types';
import { X, Search, Users, UserPlus, Check, Loader2 } from 'lucide-react';

interface NewChatModalProps {
  currentUser: UserProfile;
  onClose: () => void;
  onConversationCreated: (conversationId: string) => void;
}

export function NewChatModal({ currentUser, onClose, onConversationCreated }: NewChatModalProps) {
  const [tab, setTab] = useState<'direct' | 'group'>('direct');
  const [query, setQuery] = useState('');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [selectedUsers, setSelectedUsers] = useState<UserProfile[]>([]);
  const [groupName, setGroupName] = useState('');
  const [groupDesc, setGroupDesc] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchUsers = async () => {
      let req = supabase
        .from('users')
        .select('*')
        .neq('id', currentUser.id)
        .limit(20);

      if (query.trim()) {
        req = req.or(`username.ilike.%${query}%,display_name.ilike.%${query}%`);
      }

      const { data } = await req;
      if (data) setUsers(data);
    };
    fetchUsers();
  }, [query, currentUser.id]);

  const startDirectChat = async (targetUser: UserProfile) => {
    setLoading(true);
    try {
      // Check if direct chat already exists
      const { data: myConvs } = await supabase
        .from('conversation_members')
        .select('conversation_id, conversations!inner(type)')
        .eq('user_id', currentUser.id)
        .eq('conversations.type', 'direct');

      if (myConvs && myConvs.length > 0) {
        const convIds = myConvs.map((c) => c.conversation_id);
        const { data: shared } = await supabase
          .from('conversation_members')
          .select('conversation_id')
          .eq('user_id', targetUser.id)
          .in('conversation_id', convIds)
          .limit(1);

        if (shared && shared.length > 0) {
          onConversationCreated(shared[0].conversation_id);
          onClose();
          return;
        }
      }

      // Create new direct conversation
      const { data: newConv, error } = await supabase
        .from('conversations')
        .insert({ type: 'direct', created_by: currentUser.id })
        .select()
        .single();

      if (error || !newConv) throw error;

      await supabase.from('conversation_members').insert([
        { conversation_id: newConv.id, user_id: currentUser.id, role: 'admin' },
        { conversation_id: newConv.id, user_id: targetUser.id, role: 'member' },
      ]);

      onConversationCreated(newConv.id);
      onClose();
    } finally {
      setLoading(false);
    }
  };

  const toggleSelectUser = (user: UserProfile) => {
    setSelectedUsers((prev) =>
      prev.some((u) => u.id === user.id) ? prev.filter((u) => u.id !== user.id) : [...prev, user]
    );
  };

  const createGroupChat = async () => {
    if (!groupName.trim() || selectedUsers.length === 0) return;
    setLoading(true);
    try {
      const { data: newConv, error } = await supabase
        .from('conversations')
        .insert({
          type: 'group',
          name: groupName.trim(),
          description: groupDesc.trim() || null,
          created_by: currentUser.id,
        })
        .select()
        .single();

      if (error || !newConv) throw error;

      const membersPayload = [
        { conversation_id: newConv.id, user_id: currentUser.id, role: 'admin' },
        ...selectedUsers.map((u) => ({
          conversation_id: newConv.id,
          user_id: u.id,
          role: 'member',
        })),
      ];

      await supabase.from('conversation_members').insert(membersPayload);
      onConversationCreated(newConv.id);
      onClose();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[var(--bg-sidebar)] border border-[var(--border-color)] rounded-2xl shadow-2xl overflow-hidden">
        <div className="p-4 border-b border-[var(--border-color)] flex items-center justify-between">
          <h3 className="font-semibold text-base">New Conversation</h3>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-[var(--bg-main)] cursor-pointer">
            <X size={18} />
          </button>
        </div>

        {/* Mode Switch */}
        <div className="p-3 flex gap-2 border-b border-[var(--border-color)]">
          <button
            onClick={() => setTab('direct')}
            className={`flex-1 py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'direct' ? 'bg-[var(--accent)] text-white' : 'bg-[var(--bg-main)] text-[var(--text-secondary)]'
            }`}
          >
            <UserPlus size={15} /> Direct Chat
          </button>
          <button
            onClick={() => setTab('group')}
            className={`flex-1 py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'group' ? 'bg-[var(--accent)] text-white' : 'bg-[var(--bg-main)] text-[var(--text-secondary)]'
            }`}
          >
            <Users size={15} /> New Group
          </button>
        </div>

        <div className="p-4 space-y-3">
          {tab === 'group' && (
            <>
              <input
                type="text"
                placeholder="Group Name (required)"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-color)] text-sm focus:outline-none focus:border-[var(--accent)]"
              />
              <input
                type="text"
                placeholder="Group Description (optional)"
                value={groupDesc}
                onChange={(e) => setGroupDesc(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-main)] border border-[var(--border-color)] text-xs focus:outline-none focus:border-[var(--accent)]"
              />
            </>
          )}

          {/* User Search */}
          <div className="relative">
            <Search size={16} className="absolute left-3 top-3 text-[var(--text-secondary)]" />
            <input
              type="text"
              placeholder="Search by @username or name..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-color)] text-sm focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          {/* Results List */}
          <div className="max-h-60 overflow-y-auto space-y-1">
            {users.length === 0 ? (
              <p className="text-center text-xs text-[var(--text-secondary)] py-6">
                No other users found yet. Open an incognito window to create a 2nd test account!
              </p>
            ) : (
              users.map((u) => {
                const isSelected = selectedUsers.some((s) => s.id === u.id);
                return (
                  <button
                    key={u.id}
                    disabled={loading}
                    onClick={() => (tab === 'direct' ? startDirectChat(u) : toggleSelectUser(u))}
                    className="w-full p-2.5 rounded-xl hover:bg-[var(--bg-main)] flex items-center justify-between text-left transition cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-[var(--accent)]/20 text-[var(--accent)] font-bold flex items-center justify-center text-sm uppercase">
                        {u.display_name[0]}
                      </div>
                      <div>
                        <p className="text-sm font-medium">{u.display_name}</p>
                        <p className="text-xs text-[var(--text-secondary)]">@{u.username}</p>
                      </div>
                    </div>
                    {tab === 'group' && (
                      <div
                        className={`w-5 h-5 rounded-md flex items-center justify-center border ${
                          isSelected ? 'bg-[var(--accent)] border-[var(--accent)] text-white' : 'border-[var(--border-color)]'
                        }`}
                      >
                        {isSelected && <Check size={13} />}
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>

          {tab === 'group' && (
            <button
              onClick={createGroupChat}
              disabled={loading || !groupName.trim() || selectedUsers.length === 0}
              className="w-full py-2.5 rounded-xl bg-[var(--accent)] text-white text-sm font-medium flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer"
            >
              {loading ? <Loader2 size={16} className="animate-spin" /> : `Create Group (${selectedUsers.length} members)`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}