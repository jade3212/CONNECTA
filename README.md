# CONNECTA

Real-time messaging app (Next.js 15 + Supabase) with email OTP auth, QR/ID connect, direct + group chats, attachments, and profile/settings.

## Local run

```bash
npm install
npm run dev
```

## Deploy to Vercel

1. Push this repo to GitHub (already wired to `origin`).
2. In Vercel: **Add New → Project → import the repo**. Framework auto-detects **Next.js**; keep the defaults (`npm run build`).
3. Add these **Environment Variables** (Production + Preview), then deploy:

| Key | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon/public key |

Copy the exact values from the local `.env.local`. `.env.local` is gitignored, so it must be set in the Vercel dashboard.

## Supabase setup (one time)

Run `supabase/schema.sql` in the Supabase **SQL Editor**. It creates:

- Tables: `users`, `conversations`, `conversation_members`, `messages`, `user_blocks`
- RPCs: `ensure_user_profile`, `find_user_by_unique_id`, `start_direct_chat`, `remove_from_conversation`
- RLS policies, realtime publication (messages, conversations, users), and the `avatars` + `attachments` storage buckets

Then enable **Auth → Providers → Email** (OTP) and, under **Auth → URL Configuration**, set the Site URL to your Vercel domain.

## Notes

- `NEXT_PUBLIC_*` values are inlined at build time; changing them requires a redeploy.
- The DB schema must be applied before first use, otherwise chat/RPC calls return errors.
