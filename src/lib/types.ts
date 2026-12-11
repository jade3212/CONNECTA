export interface UserProfile {
  id: string;
  email?: string;
  display_name: string;
  username: string;
  avatar_url?: string | null;
  status?: string;
  about?: string | null;
  theme?: "light" | "dark";
  last_seen?: string | null;
  created_at?: string;
}

export interface ConversationMember {
  id?: string;
  conversation_id: string;
  user_id: string;
  role?: "admin" | "member";
  is_muted?: boolean;
  is_archived?: boolean;
  joined_at?: string;
  user?: UserProfile;
  users?: UserProfile;
}

export interface Conversation {
  id: string;
  type: "direct" | "group";
  name?: string | null;
  description?: string | null;
  avatar_url?: string | null;
  created_by?: string;
  created_at?: string;
  updated_at?: string;
  otherUser?: UserProfile;
  members?: ConversationMember[];
  lastMessage?: Message;
  last_message?: Message;
  unreadCount?: number;
}

export interface MessageReceipt {
  id?: string;
  message_id: string;
  user_id: string;
  status?: "sent" | "delivered" | "read";
  read_at?: string;
  created_at?: string;
  updated_at?: string;
}

export interface MessageReaction {
  id: string;
  message_id: string;
  user_id: string;
  emoji: string;
  created_at?: string;
}

export interface Attachment {
  id: string;
  message_id: string;
  file_url: string;
  file_name: string;
  file_type: string;
  file_size?: number;
  created_at?: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  message_type?:
    | "text"
    | "image"
    | "video"
    | "audio"
    | "file"
    | "sticker"
    | string;
  attachment_url?: string | null;
  attachment_name?: string | null;
  reply_to?: string | null;
  reply_to_id?: string | null;
  is_edited?: boolean;
  edited_at?: string | null;
  is_deleted?: boolean;
  is_pinned?: boolean;
  is_starred?: boolean;
  created_at: string;
  updated_at?: string;
  sender?: UserProfile;
  attachments?: Attachment[];
  reactions?: MessageReaction[];
  receipts?: MessageReceipt[];
}

export interface UserBlock {
  id?: string;
  blocker_id: string;
  blocked_id: string;
  created_at?: string;
}

export interface Notification {
  id: string;
  user_id: string;
  title: string;
  body: string;
  type?: string;
  is_read: boolean;
  created_at: string;
}