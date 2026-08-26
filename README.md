# goal-manager

## Cross-device sync (optional)

By default the app stores data only in the browser's `localStorage`, so it
doesn't follow you between devices. To sync across devices via a shared
account:

1. Create a free project at [supabase.com](https://supabase.com).
2. In the Supabase dashboard, open **SQL Editor** and run the contents of
   [`supabase/schema.sql`](./supabase/schema.sql).
3. Copy `.env.example` to `.env` and fill in your project's URL and anon key
   (Project Settings > API).
4. Rebuild/redeploy the app. On first load you'll be asked to sign in with
   an email magic link; signing in with the same email on another device (or
   in another app sharing the same Supabase project) gives access to the
   same data.

Without a configured `.env`, the app works exactly as before (local-only,
no login).
