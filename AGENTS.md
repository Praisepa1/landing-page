# ATRICK Tech Academy: Agent Rules

These rules apply to every task in this repository and override conflicting
suggestions in task prompts. If a requirement is ambiguous, conflicts with
these rules, or could affect production, stop and ask.

## 1. Project

- Site: https://www.atrick-tech-academy.com/ (HTML/CSS/JS today)
- Hosting: Vercel. Source: GitHub. Local development: Windows (use cross-platform commands).
- Target: one Next.js app (App Router, TypeScript, Tailwind) with Supabase
  (Postgres, Auth, Storage) and the TipTap editor.
- The live site must keep working unchanged until I explicitly approve a production switch.
- Do not assume what the existing repo contains. Inspect it first and report what you actually find.

## 2. Version 1 scope

**Build**
- Public blog: homepage, three categories (AI and Technology, Career and
  Education, Gadgets and Hardware), article pages, featured and related
  articles, search, newsletter signup.
- Admin: secure login, dashboard, TipTap editor, image uploads, draft/publish,
  category and tag management, preview, SEO title, description and canonical URL fields.
- SEO and analytics: GA4, dynamic sitemap, robots.txt, RSS, metadata and Open Graph tags.

**Database (V1 tables only)**: profiles, articles, categories, tags,
article_tags, media, newsletter_subscribers. Articles include status,
published_at, created_at, updated_at.

**Do not build yet**: ads/AdSense, affiliate management, ecommerce, payments,
courses, sponsored content, multi-author roles, article revisions, audit logs.
Keep module boundaries clean so these can be added later without rebuilding the core.

## 3. Structure

Create folders only when a milestone needs them. Intended layout:
`app/` (routes incl. `blog/`, `admin/`, `api/`), `components/`, `lib/`
(`supabase/`, `auth/`, `validations/`), `public/legacy/` (existing site),
`supabase/migrations/`, `docs/`. No duplicate implementations or needless abstractions.

## 4. Working rules

- One milestone at a time. Produce a plan first and wait for my approval before writing code.
- Never work on `main`. Use a feature branch and commit after each completed milestone.
- No parallel agents on shared files.
- Inspect existing code before changing it. Reuse what exists where practical.
- Ask before: installing major dependencies, changing the database schema,
  editing `vercel.json`, changing domain or production settings, deleting or
  moving existing files, or replacing existing services.
- Never run destructive commands without explicit approval: force push, hard
  reset, recursive delete, dropping tables, destructive migrations.
- A milestone is not done until lint, type checking, the production build and
  relevant tests have run. Report actual results, including failures.
- Never fabricate test results, analytics, deployment status or integration status.

## 5. Migration rules

- Before changing anything, inventory all pages, assets, navigation links, URL
  patterns (including `.html` URLs), forms, third-party services and external
  integrations.
- Preserve every existing public URL. Add 301 redirects for anything that moves.
- Prefer keeping the working legacy site under `public/legacy/` with rewrites over rewriting it.
- When converting a page to a Next.js route, preserve its content, appearance,
  functionality, form submissions, links and query parameters, and check that
  asset paths still resolve.
- Do not remove the original implementation until its replacement is verified.
- Test routes, navigation, forms and assets on a Vercel preview deployment
  before requesting a production switch.

## 6. Security

**Auth**
- Server-managed sessions. Verify authentication and role inside every server
  action and route handler. Middleware is an extra layer, never the only check.
- Verify admin roles server-side. Users must never be able to promote themselves.

**Secrets**
- Service-role keys and all secrets are server-only: never in client code, logs,
  prompts or committed files.
- Local secrets go in `.env.local` (gitignored). Keep `.env.example` with variable names only.

**Supabase**
- Use a development project. Never use production data for testing.
- Row Level Security on every table. Public visitors can read published
  articles only. Only authorized admins can write. Never use "any authenticated
  user" as a write rule.
- Prepare SQL migrations for my review. Never apply them to production without approval.

**Content and uploads**
- Sanitize article content server-side before rendering, or render from validated editor JSON.
- Validate all input. Validate image MIME type, extension and size on upload.
- Restrict upload destinations and permissions. Don't expose private storage URLs.
- Rate-limit login and newsletter endpoints.

## 7. SEO and quality

- Every public page: unique title, meta description, canonical URL, Open Graph metadata.
- Semantic HTML, correct heading order, descriptive alt text, keyboard-accessible
  navigation, responsive layouts. Target WCAG 2.2 AA and Lighthouse 90+ where practical.
- Never add fake articles, analytics, testimonials or records. Show real data or clear empty states.

## 8. Antigravity permissions

**Terminal**: auto-run only read-only inspection, lint, type checking, tests
and production builds. Everything else needs my approval.

## 9. Milestone report

At the end of each milestone, report: objective, files created/modified/deleted,
branch and commit hash, lint / type check / test / build results, open issues
or risks, and the proposed next milestone.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
