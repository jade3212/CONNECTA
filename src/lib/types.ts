export interface UserProfile {
  id: string;
  username: string;
  display_name: string;
  email: string;
  avatar_url?: string | null;
  about?: string | null;
  last_seen: string;
  created_at: string;
}

export interface ConversationMember {
  id: string;
  conversation_id: string;
  user_id: string;
  role: 'admin' | 'member';
  is_archived: boolean;
  is_muted: boolean;
  joined_at: string;
  users?: UserProfile;
}

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string | null;
  message_type: 'text' | 'image' | 'video' | 'file' | 'audio' | 'system';
  reply_to?: string | null;
  is_pinned?: boolean;
  is_starred?: boolean;
  edited_at?: string | null;
  created_at: string;
  sender?: UserProfile;
}

export interface Conversation {
  id: string;
  type: 'direct' | 'group';
  name?: string | null;
  description?: string | null;
  avatar_url?: string | null;
  created_by?: string | null;
  created_at: string;
  members?: ConversationMember[];
  last_message?: Message | null;
  unread_count?: number;
}