# Supabase Development Setup & M2 Verification

## 1. Apply the V1 Migration (Development Project Only)
1. Open your **development** Supabase project in the Supabase Dashboard.
2. Review [0001_v1_blog_schema.sql](../supabase/migrations/0001_v1_blog_schema.sql).
3. Run the SQL in **SQL Editor** (or via `supabase db push` linked to your dev project).

## 2. Disable Public Sign-Ups & Bootstrap the Admin User
1. Go to **Authentication → Sign In / Providers** (User Signups) and **disable** "Allow new users to sign up".
2. Go to **Authentication → Users → Add user → Create new user** and create your admin user with email + strong password.
   - The `on_auth_user_created` trigger automatically creates a `public.profiles` row with `role = 'reader'`.
3. Run the following SQL in **SQL Editor** (substituting your admin email):

```sql
UPDATE public.profiles
SET role = 'admin',
    updated_at = now()
WHERE email = lower(trim('YOUR_ADMIN_EMAIL@example.com'));

SELECT id, email, role, created_at
FROM public.profiles
WHERE role = 'admin';
```

## 3. Local Environment Variables (`.env.local`)
Keep secrets strictly in `.env.local` (gitignored). Use the variable names from [.env.example](../.env.example):
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or `NEXT_PUBLIC_SUPABASE_ANON_KEY`)
- `SUPABASE_SECRET_KEY` (or `SUPABASE_SERVICE_ROLE_KEY`)
- `DEV_SUPABASE_PROJECT_REF` (required safety guard for live RLS tests; must match the `<ref>` in `https://<ref>.supabase.co`)
- `TEST_ADMIN_EMAIL` / `TEST_ADMIN_PASSWORD` (optional for admin login verification inside the RLS suite)

## 4. Running Tests

Unit tests (offline, no `.env.local` required):
```bash
node --test tests/m2-unit.test.ts
```

Full test suite including live development RLS & Auth tests (loads `.env.local` and refuses to run unless `NEXT_PUBLIC_SUPABASE_URL` matches `DEV_SUPABASE_PROJECT_REF`):
```bash
node --env-file=.env.local --test
```
