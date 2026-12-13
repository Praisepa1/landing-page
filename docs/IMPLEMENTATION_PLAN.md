# Implementation Plan — Atrick Tech Academy Next.js + Blog/Admin Migration

**Status:** Approved Plan (TASK 001 Audit)  
**Branch:** `feature/nextjs-migration`  
**Repository:** `https://github.com/Praisepa1/landing-page.git`  
**Production Site:** `https://www.atrick-tech-academy.com/`

---

## 1. Existing Structure and Functionality (Evidence-Based)

### 1.1 Repository Inventory (Pre-Move Paths)
Inspected at commit `112f6c7` (parent `0468736` on `main`, **pre-move paths prior to M1's `git mv` into `public/legacy/`**). The repository at audit time was a pure static HTML/CSS/vanilla-JS website with no build tool, framework, package manager, or server code:

| Pre-Move Path | Size | Role |
|---|---:|---|
| `index.html` *(pre-move; now [public/legacy/index.html](../public/legacy/index.html))* | 20,187 B | Main landing page (`AI Engineering Masterclass — Build Anything with AI`) |
| `register/register.html` *(pre-move; now [public/legacy/register/register.html](../public/legacy/register/register.html))* | 15,071 B | 3-step cohort registration & payment page |
| `styles/style.css` *(pre-move; now [public/legacy/styles/style.css](../public/legacy/styles/style.css))* | 20,960 B | Main stylesheet (CSS variables, layout, responsive rules) |
| `styles/register.css` *(pre-move; now [public/legacy/styles/register.css](../public/legacy/styles/register.css))* | 9,185 B | Registration page stylesheet (extends `style.css`) |
| `js/script.js` *(pre-move; now [public/legacy/js/script.js](../public/legacy/js/script.js))* | 5,853 B | Landing page interactions (6 vanilla JS IIFEs) |
| `js/register.js` *(pre-move; now [public/legacy/js/register.js](../public/legacy/js/register.js))* | 19,220 B | Multi-step validation, coupon check, Paystack checkout, bank-transfer screenshot upload, Apps Script POST, WhatsApp link builder |
| `images/instructor.png` *(pre-move; now [public/legacy/images/instructor.png](../public/legacy/images/instructor.png))* | 1,868,958 B (**1,825.2 KB**) | Instructor portrait used twice in `index.html` (**> 500 KB**) |
| `images/favicon.png` *(pre-move; now [public/legacy/images/favicon.png](../public/legacy/images/favicon.png))* | 841,972 B (**822.2 KB**) | Unused image file in `images/` (**> 500 KB**) |
| `images/Flyer1.png` *(pre-move; now [public/legacy/images/Flyer1.png](../public/legacy/images/Flyer1.png))* | 131,273 B (128.2 KB) | Active `<link rel="icon">` on both HTML pages |
| `images/Flyer.png` *(pre-move; now [public/legacy/images/Flyer.png](../public/legacy/images/Flyer.png))* | 116,949 B (114.2 KB) | Older flyer image, currently unreferenced |
| [AGENTS.md](../AGENTS.md) | 5,660 B | Repository rules (added on `feature/nextjs-migration`) |

**Absent from repository:** `package.json`, lockfiles, `vercel.json`, `.gitignore`, `.env*`, CI/CD workflows, `robots.txt`, `sitemap.xml`, RSS feed, `/blog`, `/admin`, and Google Apps Script server source (`Code.gs`).

### 1.2 Git Branches & History
- **Branches:** `main` (at `0468736`, matching `origin/main`), `feature/nextjs-migration` (at `112f6c7` with `AGENTS.md`).
- **Commit history:** 9 original commits (`ae3c69c` on 2026-07-21 through `0468736` on 2026-07-30) plus `112f6c7`.
- **Git history secret scan:** All 9 original commits were scanned. **No secret keys (`sk_*`), service-role keys, passwords, or `.env` files exist anywhere in git history or current files.**

### 1.3 Client-Side Functionality
- **Landing page (`js/script.js`):** Mobile burger menu toggle, 8-module curriculum accordion (single open item), auto-playing 3-slide testimonial carousel with dot navigation, button ripple animation, scroll-triggered back-to-top button, and smooth-scroll anchor offset for the sticky navbar.
- **Registration page (`js/register.js`):**
  1. **Step 1–3 navigation & validation:** Client-side field validation before advancing steps.
  2. **Coupon check:** Sends `POST` (`Content-Type: text/plain;charset=utf-8` to avoid CORS preflight) with `{ action: 'checkCoupon', code }` to `CONFIG.APPS_SCRIPT_URL`. Expects `{ valid, slotNumber, message }`. Waives the ₦5,000 fee if valid.
  3. **Paystack payment:** Calls `PaystackPop.setup({...})` (`https://js.paystack.co/v1/inline.js`) for ₦5,000 (`500000` kobo, `NGN`) with a client-generated `ref` (`AIEM-<timestamp>-<random>`). On callback, posts `{ action: 'verifyPaystack', reference }` to `APPS_SCRIPT_URL` and checks `verifyRes.verified`.
  4. **Bank transfer payment:** Displays hardcoded UBA bank details (`register/register.html`) and accepts an image screenshot (`accept="image/*"`, max 5 MB) converted client-side via `FileReader.readAsDataURL` into a base64 string.
  5. **Registration submission:** Posts `{ action: 'register', ...baseData, ...paymentPayload }` to `APPS_SCRIPT_URL`.
  6. **Confirmation:** Displays a success view with a pre-filled `https://wa.me/2349168547739?text=...` link.

### 1.4 Personal Data Collected by the Registration Form
`register/register.html` + `js/register.js` collect and transmit personal data from users aged **13+** (`min="13"`, `max="100"`):
- **Direct PII (Step 1):** `fullName`, `email`, `phone` (WhatsApp number), `age` (13–100), `location` (city).
- **Profile / Marketing Data (Step 2):** `occupation`, `experience` (with AI tools), `goal`, `source` (optional acquisition channel).
- **Payment & Consent Data (Step 3):** `couponCode` (optional), `paymentMethod` (`paystack` or `banktransfer`), `paymentScreenshot` (base64 data URL) + `paymentScreenshotName`, `terms` (boolean), `updates` (marketing opt-in boolean).
- **External transmission:**
  - Sent to `CONFIG.APPS_SCRIPT_URL` (`script.google.com`) via browser `fetch`.
  - `email`, `full_name`, and `phone` passed to Paystack (`PaystackPop.setup`).
  - `fullName`, `email`, and payment/coupon status embedded in the `wa.me` URL query string on success.

### 1.5 Third-Party CDNs, Fonts, Scripts & Services
| Service | Where Used | Purpose |
|---|---|---|
| Google Fonts (`fonts.googleapis.com` / `fonts.gstatic.com`) | `index.html`, `register/register.html` | `Poppins` (400–800), `Dancing Script` (600, 700), `Inter` (400–600) |
| Unsplash (`images.unsplash.com`) | `index.html` (lines 82–85, 336, 343, 350) | 4 hero trust avatars (`w=80&q=80`) + 3 testimonial avatars (`w=100&q=80`) |
| Meta / Facebook domain verification | `index.html` (line 10) | `<meta name="facebook-domain-verification" ...>` tag (no Meta Pixel JS present) |
| Paystack Inline (`js.paystack.co/v1/inline.js`) | `register/register.html` (line 16), `js/register.js` | Card payment iframe checkout |
| Google Apps Script (`script.google.com/macros/s/.../exec`) | `js/register.js` (line 13, lines 329–340) | Registration storage, coupon validation, Paystack verification |
| WhatsApp (`wa.me`) | `js/register.js` (line 486) | Post-registration confirmation message link |

### 1.6 Hardcoded Endpoints / Client Keys Found
*(No secret values printed; location and type only.)*
- `js/register.js` line 16 (`CONFIG.PAYSTACK_PUBLIC_KEY`): Hardcoded **live Paystack public key** (`pk_live_*`). Public keys are intended for client-side checkout, but hardcoding a live key couples development/preview testing to live payments instead of environment configuration.
- `js/register.js` line 13 (`CONFIG.APPS_SCRIPT_URL`): Hardcoded **Google Apps Script Web App `/exec` URL** containing its deployment ID.
- `index.html` line 10: Public `facebook-domain-verification` meta tag token.
- `register/register.html` lines 225–227 & `js/register.js` line 22: Hardcoded bank account details and WhatsApp number.

### 1.7 Backend, Database, Auth & Payment Status
- **Backend / Database:** **None in this repo.** Registration, coupon slots, and Paystack verification are delegated to an external Google Apps Script web app whose source (`Code.gs`), backing store, rate limiting, and verification logic are **Unverified**.
- **Authentication:** None in this repo.
- **Payments:** Live Paystack inline checkout + manual bank transfer screenshot upload (`js/register.js`).

### 1.8 Deployment & Domain Configuration (From Repo)
- **Unverified:** There is no `vercel.json` or CI/CD configuration in the repo. Vercel project settings, root/output directory, `www` vs apex (`atrick-tech-academy.com`) redirect rules, TLS, and environment variables cannot be verified from git alone.

---

## 2. URL Inventory and Regression Risks

### 2.1 Complete URL & Link Inventory
| URL / Path | Source | Target / Behavior | Notes |
|---|---|---|---|
| `/` | Root entry | Serves `index.html` | Primary landing page |
| `/index.html` | `register/register.html` (lines 25, 32, 282) | Explicit `.html` home link | Must continue resolving (`200` or `301` to `/`) |
| `/register/register.html` | `index.html` (lines 41, 76, 373) | Registration page | Must continue resolving (`200`) |
| `/styles/style.css` | `index.html` (line 13), `register/register.html` (line 12) | Main CSS | Root-relative reference |
| `/styles/register.css` | `register/register.html` (line 13) | Registration CSS | Root-relative reference |
| `/js/script.js` | `index.html` (line 441) | Main JS | Root-relative reference |
| `/js/register.js` | `register/register.html` (line 296) | Registration JS | Root-relative reference |
| `/images/Flyer1.png` | `index.html` (line 8), `register/register.html` (line 8) | Favicon | Root-relative reference |
| `/images/instructor.png` | `index.html` (lines 103, 245) | Instructor photo | Root-relative reference |
| `/images/favicon.png`, `/images/Flyer.png` | `images/` directory | Unreferenced in HTML | Keep in legacy assets during migration |
| `#top`, `#why`, `#curriculum`, `#learn`, `#stories`, `#contact`, `#instructor`, `#register` | `index.html` nav/CTAs/footer | In-page section anchors | Work on `/` |
| `#faq` | `index.html` (lines 36, 409) | **Broken anchor** | No `id="faq"` element exists in `index.html` |
| `#` (socials & terms) | `index.html` (lines 255–258, 425–429), `register/register.html` (line 251) | Placeholder links | Social icons & terms link point to `#` |
| `#top` labeled `Blog` | `index.html` (line 412) | Footer placeholder | Currently points to `#top`; update to `/blog` when `/blog` launches (or after approval) |
| `tel:+2349168547739`, `mailto:praisepatrick112@gmail.com` | `index.html` (lines 417–418) | Contact links | Keep intact |

### 2.2 SEO, Form & Asset Regression Risks
1. **SEO & Verification Risks:**
   - **Facebook domain verification:** Dropping `<meta name="facebook-domain-verification" ...>` on `/` would break Meta Business verification. Preserve in Next.js metadata once `/` is converted, and keep `public/legacy/index.html` intact until then.
   - **Duplicate `/legacy/*` indexing:** Serving files out of `public/legacy/` exposes `/legacy/index.html` and `/legacy/register/register.html` as direct paths unless `X-Robots-Tag: noindex` is set on `/legacy/:path*`.
   - **Missing SEO infrastructure today:** No canonical URLs, Open Graph tags, `robots.txt`, `sitemap.xml`, RSS feed, or GA4 currently exist; adding them for `/blog` (and later converted pages) must not accidentally `Disallow` legacy paths.
   - **Trailing/extension URL preservation:** `register/register.html` links to `/index.html`, and `index.html` links to `/register/register.html`. Any Next.js routing change that returns 404 for `/index.html` or `/register/register.html` will break navigation and external bookmarks.
2. **Form & Payment Regression Risks:**
   - **Apps Script CORS / Payload Breakage:** Moving `register.html` into Next.js or adding strict CSP headers later (`connect-src`) without allowing `https://script.google.com`, `https://script.googleusercontent.com`, `https://js.paystack.co`, and `https://api.paystack.co` would break coupon checks, Paystack verification, and form submission. Keeping M1 as a pure move with **no CSP** prevents this risk.
   - **No server-side ownership in repo:** Because `Code.gs` is external, any change to the form payload shape in `js/register.js` would break registration until registration is intentionally migrated to Next.js + Supabase in a later phase.
   - **Brand mismatch observed:** `index.html` displays `"Powered by Atrick Tech Academy"`, while `register/register.html` line 29 displays `"Powered by Future Creators Academy"`. Leave unchanged during legacy preservation unless approved.
3. **Asset & Performance Risks:**
   - **Oversized PNGs:** `images/instructor.png` (**1,825.2 KB**) and `images/favicon.png` (**822.2 KB**) exceed 500 KB and impact LCP/Lighthouse performance on `/`. Keep legacy files untouched during initial `public/legacy/` move; optimize when converting `/` to Next.js.
   - **External Unsplash dependencies:** 7 external `images.unsplash.com` URLs could fail or rate-limit externally; when `/` is converted later, consider self-hosting or `next/image` configuration.
   - **Broken `#faq` link & placeholder `#` links:** Pre-existing on `index.html` and `register/register.html`. Flagged for cleanup when legacy pages are converted.

---

## 3. Migration Plan (Legacy Preservation First, `/blog` & `/admin` Next)

### 3.1 Strategy Overview
1. **Add `.gitignore` first**, then initialize one Next.js (App Router, TypeScript, Tailwind CSS) project in the repository root without removing or altering the legacy site's content or behavior.
2. **Move the untouched legacy site into `public/legacy/` using `git mv`** (pure move with no CSP added in M1), configure `next.config.ts` `rewrites` so every existing URL behaves identically on day one, and add an `X-Robots-Tag: noindex` response header for `/legacy/:path*`.
3. **Build Version 1 `/blog` and `/admin` routes, Supabase backend, SEO endpoints (`/sitemap.xml`, `/robots.txt`, `/rss.xml`), and GA4** alongside the rewritten legacy pages.
4. **Verify everything on a separate Vercel Preview project** (created from the same repo with Next.js Framework Preset, no custom domain, and its own env vars; keeping the existing production Vercel project, `main`, and domain untouched) covering legacy routes, registration form, `/blog`, and `/admin` before repointing the domain at launch.
5. **Convert legacy pages (`/` and `/register/register.html`) to native Next.js routes in a later, separate phase** after V1 `/blog` and `/admin` are live and stable.

### 3.2 Handling Relative & Root-Relative Asset Paths Under `public/legacy/`
**Finding:** Every asset and internal page reference inside `index.html` and `register/register.html` uses **root-relative paths**:
- `/styles/style.css`, `/styles/register.css`
- `/js/script.js`, `/js/register.js`
- `/images/Flyer1.png`, `/images/instructor.png`
- `/index.html`, `/register/register.html`

**Options Evaluated:**
- **Option A (Recommended): Move all legacy files (`index.html`, `register/`, `styles/`, `js/`, `images/`) under `public/legacy/` via `git mv` and add `beforeFiles` rewrites + `X-Robots-Tag: noindex` in `next.config.ts`.**
  - Rewrite rules in `next.config.ts` (`beforeFiles`):
    - `/` → `/legacy/index.html`
    - `/index.html` → `/legacy/index.html`
    - `/register/register.html` → `/legacy/register/register.html`
    - `/styles/:path*` → `/legacy/styles/:path*`
    - `/js/:path*` → `/legacy/js/:path*`
    - `/images/:path*` → `/legacy/images/:path*`
  - Response header in `next.config.ts` (`headers`):
    - Source `/legacy/:path*` → `X-Robots-Tag: noindex` (prevents duplicate indexing of direct `/legacy/...` URLs while keeping `/` indexable).
    1. Strictly follows `AGENTS.md` Section 3 (`public/legacy/` for the existing site) and keeps all legacy files in a single isolated directory with `git mv` history preservation and zero edits to the HTML/CSS/JS files.
    2. Keeping M1 as a pure move with **no CSP** avoids inadvertently blocking inline styles/scripts, Google Fonts, Paystack, or Apps Script redirects.
    3. Prevents filename collisions in `public/` when Next.js `/blog` and `/admin` add their own static assets (which can live in `public/assets/` or Supabase Storage).
    4. Keeps every single legacy URL (`/`, `/index.html`, `/register/register.html`, `/styles/*`, `/js/*`, `/images/*`) working identically at the exact same public URLs.
    5. `app/page.tsx` is **not** created during V1 (only `app/blog/`, `app/admin/`, `app/api/`, etc. exist), so there is no route conflict with `/` -> `/legacy/index.html`.
  - **Vercel Configuration Note:** Keep the existing Vercel project (`main`, static `Other` preset, and `www.atrick-tech-academy.com` domain) completely untouched. Create a **separate Vercel project** connected to the same GitHub repository for the migration (Next.js Framework Preset, no custom domain, own Preview/Production env vars). At launch, repoint the domain to the new project and keep the old project intact as an instant rollback.
- **Option B (Not Recommended): Keep `styles/`, `js/`, `images/`, `register/` directly at `public/` root.**
  - Works without asset rewrites, but splits the legacy site across 4 top-level `public/` folders and risks future collisions with Next.js assets in `public/images/` or `public/js/`.

*(Note: When `/blog` is live, the only optional HTML link update on `public/legacy/index.html` would be changing the footer `Blog` link from `#top` to `/blog` — only with explicit approval.)*

---

## 4. Proposed Next.js Folder Structure

Aligned with `AGENTS.md` Section 3 (folders created only as each milestone requires them):

```text
.
├── AGENTS.md
├── docs/
│   └── IMPLEMENTATION_PLAN.md
├── .gitignore                     # Added first in M1 before installing packages
├── .env.example                   # Variable names only (never values)
├── next.config.ts                 # Rewrites for public/legacy/*, X-Robots-Tag noindex on /legacy/:path*, image domains (no CSP in M1)
├── package.json
├── tsconfig.json
├── postcss.config.mjs             # Tailwind CSS config (v4 or tailwind.config.ts for v3)
├── public/
│   └── legacy/                    # Untouched legacy site moved via git mv, served via rewrites
│       ├── index.html
│       ├── register/
│       │   └── register.html
│       ├── styles/
│       │   ├── style.css
│       │   └── register.css
│       ├── js/
│       │   ├── script.js
│       │   └── register.js
│       └── images/
│           ├── favicon.png
│           ├── Flyer.png
│           ├── Flyer1.png
│           └── instructor.png
├── supabase/
│   └── migrations/                # SQL migrations reviewed before applying
│       └── 0001_v1_blog_schema.sql
├── app/
│   ├── layout.tsx                 # Shared fonts/GA4 wrapper for Next.js routes (blog/admin)
│   ├── globals.css
│   ├── sitemap.ts                 # Dynamic sitemap (static public routes + published articles + categories)
│   ├── robots.ts                  # robots.txt (disallow /admin and /api/admin)
│   ├── rss.xml/
│   │   └── route.ts               # Dynamic RSS 2.0 feed of published articles
│   ├── blog/
│   │   ├── page.tsx               # Blog index: featured, latest, category filter, search, newsletter
│   │   ├── category/
│   │   │   └── [slug]/page.tsx    # Category archive (3 V1 categories)
│   │   └── [slug]/page.tsx        # Article page (rendered from content_json, OG tags, related articles)
│   ├── admin/
│   │   ├── login/page.tsx         # Admin sign-in page
│   │   ├── page.tsx               # Admin dashboard (articles list, status filters, quick actions)
│   │   ├── articles/
│   │   │   ├── new/page.tsx       # TipTap editor + SEO fields + cover image alt
│   │   │   └── [id]/page.tsx      # Edit/preview/publish existing article
│   │   └── taxonomy/page.tsx      # Category & tag management
│   └── api/
│       ├── newsletter/route.ts    # Rate-limited newsletter signup handler
│       ├── admin/
│       │   └── upload/route.ts    # Authenticated admin image upload (~4 MB cap for Vercel body limit, or signed Storage upload URL)
│       └── health/route.ts        # Optional minimal health endpoint
├── components/
│   ├── blog/                      # ArticleCard, CategoryPills, SearchBar, NewsletterForm, ArticleRenderer
│   └── admin/                     # TipTapEditor, ArticleForm, MediaUploader, TaxonomyManager
└── lib/
    ├── supabase/
    │   ├── client.ts              # Browser Supabase client (anon key only)
    │   ├── server.ts              # Cookie-based SSR Supabase client
    │   └── admin.ts               # Server-only service-role helper (strictly guarded)
    ├── auth/
    │   └── require-admin.ts       # Server-side session + profiles.role === 'admin' verification
    ├── rate-limit.ts              # Rate limiter for login & newsletter endpoints
    ├── sanitize.ts                # Server-side TipTap content_json validation & safe rendering helpers
    └── validations/               # Zod schemas for articles, categories, tags, uploads, newsletter
```

---

## 5. Version 1 Database & RLS Strategy (Supabase)

Strictly limited to the 7 V1 tables defined in `AGENTS.md`:

### 5.1 V1 Tables
1. **`profiles`**
   - `id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE`
   - `email text NOT NULL UNIQUE`
   - `full_name text`
   - `avatar_url text`
   - `role text NOT NULL DEFAULT 'reader' CHECK (role IN ('reader', 'admin'))`
   - `created_at timestamptz NOT NULL DEFAULT now()`
   - `updated_at timestamptz NOT NULL DEFAULT now()`
2. **`categories`**
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `name text NOT NULL UNIQUE`
   - `slug text NOT NULL UNIQUE`
   - `description text`
   - `created_at timestamptz NOT NULL DEFAULT now()`
   - *Seeded V1 categories:* `AI and Technology`, `Career and Education`, `Gadgets and Hardware`
3. **`tags`**
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `name text NOT NULL UNIQUE`
   - `slug text NOT NULL UNIQUE`
   - `created_at timestamptz NOT NULL DEFAULT now()`
4. **`articles`**
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `author_id uuid NOT NULL REFERENCES profiles(id)`
   - `category_id uuid NOT NULL REFERENCES categories(id)`
   - `title text NOT NULL`
   - `slug text NOT NULL UNIQUE`
   - `excerpt text`
   - `content_json jsonb NOT NULL` (**single source of truth**: validated TipTap JSON document, rendered directly on the server)
   - `cover_image_url text`
   - `cover_image_alt text`
   - `featured boolean NOT NULL DEFAULT false`
   - `status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published'))`
   - `seo_title text`
   - `seo_description text`
   - `canonical_url text`
   - `published_at timestamptz`
   - `created_at timestamptz NOT NULL DEFAULT now()`
   - `updated_at timestamptz NOT NULL DEFAULT now()`
   - *Indexes:* `(status, published_at DESC)`, `(category_id, status)`, `(slug)`, full-text GIN index on title/excerpt for `/blog` search.
5. **`article_tags`**
   - `article_id uuid NOT NULL REFERENCES articles(id) ON DELETE CASCADE`
   - `tag_id uuid NOT NULL REFERENCES tags(id) ON DELETE CASCADE`
   - `PRIMARY KEY (article_id, tag_id)`
6. **`media`**
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `uploaded_by uuid NOT NULL REFERENCES profiles(id)`
   - `bucket text NOT NULL`
   - `storage_path text NOT NULL UNIQUE`
   - `public_url text`
   - `mime_type text NOT NULL`
   - `size_bytes integer NOT NULL`
   - `alt_text text`
   - `created_at timestamptz NOT NULL DEFAULT now()`
7. **`newsletter_subscribers`**
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `email text NOT NULL UNIQUE`
   - `status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'unsubscribed'))`
   - `source text DEFAULT 'blog'`
   - `created_at timestamptz NOT NULL DEFAULT now()`

### 5.2 Row Level Security (RLS) Strategy
- **Supabase Auth configuration:** **Disable public sign-ups** in Supabase Auth settings so visitors cannot self-register; admin accounts are provisioned/invited only by the project owner in Supabase Auth and granted `role = 'admin'` in `profiles`.
- **Admin `profiles` row creation (M2):** Define a `SECURITY DEFINER` Postgres trigger on `auth.users` (`AFTER INSERT`) that creates a `profiles` row with default `role = 'reader'`, plus an owner-only bootstrap step (a reviewed SQL seed/script or Supabase SQL Editor `UPDATE public.profiles SET role = 'admin' WHERE email = ...` after creating the owner's Auth user) so no client or public endpoint can ever assign `'admin'`.
- **Enable RLS on all 7 tables** (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY;`).
- Helper SQL function `public.is_admin()` (`SECURITY DEFINER`, `SET search_path = public`): checks `EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')`.
- **Never** use `auth.role() = 'authenticated'` as a write policy.
- **Prevent privilege escalation:** No client-facing `INSERT` or `UPDATE` policy on `profiles.role`; users cannot promote themselves. Admin role assignment is done only via SQL migration/manual DB seed in Supabase.

| Table | `SELECT` Policy | `INSERT` / `UPDATE` / `DELETE` Policy |
|---|---|---|
| `profiles` | User can read own profile (`auth.uid() = id`), or public read of non-sensitive author display info (`full_name`, `avatar_url`) via a safe view / server query; admin can read all | Admin only (`is_admin()`); users cannot modify `role` |
| `categories` | Public (`true`) | Admin only (`is_admin()`) |
| `tags` | Public (`true`) | Admin only (`is_admin()`) |
| `articles` | Public (`status = 'published' AND published_at <= now()`); Admin (`is_admin()`) sees all drafts & published | Admin only (`is_admin()`) |
| `article_tags` | Public if parent article is published; Admin sees all | Admin only (`is_admin()`) |
| `media` | Admin only (`is_admin()`) | Admin only (`is_admin()`) |
| `newsletter_subscribers` | Admin only (`is_admin()`) — never publicly readable | Public inserts routed **only** through server route handler (`/api/newsletter`) with honeypot + DB duplicate/rate check (no direct anon `INSERT` or `SELECT` policy needed) |

- **Storage Bucket (`blog-media`):** Public read for published blog images only; writes restricted strictly to authenticated admins via `/api/admin/upload`, capped at **~4 MB** (below Vercel's ~4.5 MB serverless request body limit) and enforcing MIME allowlist (`image/jpeg`, `image/png`, `image/webp`), extension match, and file size validation.

---

## 6. Vercel Preview and Production Plan

1. **Development Supabase Project First:** Provision a dedicated development Supabase project (never test against production data) with public sign-ups disabled in Auth. Store credentials only in `.env.local` (gitignored) and document variable names in `.env.example`.
2. **Separate Vercel Migration Project (Preview & Staging):**
   - Create a **separate Vercel project** from the same GitHub repository for the migration (**Next.js** Framework Preset, no custom domain, own environment variables). The existing production Vercel project, `main` branch, and `www.atrick-tech-academy.com` domain stay completely untouched.
   - Configure environment variables on the new migration project (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_GA_MEASUREMENT_ID`).
   - Push feature branches to GitHub so the new Vercel project builds isolated Preview URLs (`https://<migration-preview>.vercel.app`).
3. **Preview Verification Checklist (Before Any Production Switch):**
   - Legacy landing page (`/`, `/index.html`) renders identically; CSS, JS, images, accordion, testimonial carousel, and `<meta name="facebook-domain-verification">` are intact; `/legacy/*` returns `X-Robots-Tag: noindex`.
   - Legacy registration page (`/register/register.html`) loads styles/scripts cleanly, coupon check works, Paystack inline opens, bank transfer screenshot upload works, and WhatsApp link generates properly.
   - `/blog`, `/blog/category/[slug]`, `/blog/[slug]`, search, and newsletter signup work end-to-end with real DB records or clean empty states.
   - `/admin` login, role enforcement (non-admin rejected), TipTap create/edit/preview/publish, image upload validation, and category/tag management pass.
   - `/sitemap.xml`, `/robots.txt`, `/rss.xml`, canonical URLs, Open Graph tags, keyboard navigation, and Lighthouse targets (90+ where practical) verified on Preview.
4. **Production Switch & Rollback (Only After Explicit Approval):**
   - **Before merging to `main`:** Create branch `legacy-main` from the current production commit (`0468736`) and set the old Vercel project's Production Branch to `legacy-main` (or disconnect its Git integration), so merging to `main` cannot redeploy the old project.
   - Configure production environment variables on the new Next.js Vercel project (pointing to the production Supabase project with reviewed SQL migration applied and public sign-ups disabled).
   - Merge approved branch to `main`, repoint `www.atrick-tech-academy.com` (and apex domain) to the new Next.js Vercel project, and re-verify `https://www.atrick-tech-academy.com/` immediately post-launch.
   - Keep the old static Vercel project intact (pinned to `legacy-main` or Git-disconnected) as a zero-build rollback target if the domain needs to be repointed back.

---

## 7. Milestones with Acceptance Criteria

Each milestone runs sequentially on a feature branch, requires plan approval before coding, and finishes with lint, type check, relevant tests, and production build passing plus a Milestone Report.

| Milestone | Scope | Acceptance Criteria |
|---|---|---|
| **M1: Next.js Scaffold & Legacy Preservation** | Add `.gitignore` first, initialize Next.js (App Router, TS, Tailwind), move legacy site to `public/legacy/` via `git mv` (pure move, no CSP), configure `next.config.ts` rewrites + `X-Robots-Tag: noindex` for `/legacy/:path*`, create `.env.example`, and create a separate Vercel migration project (Next.js preset, no custom domain, own env vars) leaving the existing project and `main` untouched. *(Follow-up separate commit after M1: compress `instructor.png`.)* | `/`, `/index.html`, `/register/register.html`, `/styles/*`, `/js/*`, `/images/*` all return `200` with matching content types & bytes; `/legacy/*` returns `X-Robots-Tag: noindex`; `/blog` and `/admin` return `404`; Google Fonts and Paystack script load without console errors; `lint`, `tsc`, `build` pass. |
| **M2: V1 Supabase Schema, Migrations & Auth Foundation** | Draft SQL migration for all 7 V1 tables (incl. `articles.cover_image_alt`, `content_json` as single source of truth, `media` table admin-only) + RLS + Storage bucket policies + `auth.users` profile trigger & admin bootstrap; disable public sign-ups in Supabase Auth; implement `lib/supabase/*`, `lib/auth/require-admin.ts`, admin login (`/admin/login`) relying on Supabase Auth rate limits, seed 3 V1 categories. | Migration reviewed & applied to dev Supabase; public sign-ups disabled; admin profile creation documented & verified; `media` table admin-only; unauthenticated/non-admin users cannot read drafts, media, subscriber emails, or write any table; server actions/routes verify session + `admin` role independently of middleware; `lint`, `tsc`, tests, `build` pass. |
| **M3a: Admin Dashboard, TipTap Editor & Articles CRUD** | Build `/admin` dashboard, TipTap editor (`/admin/articles/new`, `/admin/articles/[id]`) persisting validated `content_json` as source of truth, draft/publish workflow, preview mode, SEO fields (`seo_title`, `seo_description`, `canonical_url`, `cover_image_alt`). | Admin can create, preview, edit, and publish/unpublish articles; TipTap `content_json` validated/sanitized server-side; non-admins blocked at both UI & API; `lint`, `tsc`, tests, `build` pass. |
| **M3b: Admin Media Uploads & Taxonomy Management** | Build image upload pipeline (`/api/admin/upload` capped at ~4 MB for Vercel body limit) with MIME/extension/size validation + `media` table records, and `/admin/taxonomy` category & tag management. | Admin can upload validated images (`jpg/png/webp`, ~4 MB cap), attach cover images with alt text, and manage categories/tags; invalid/oversized/unauthenticated uploads rejected; `lint`, `tsc`, tests, `build` pass. |
| **M4: Public `/blog`, Search & Newsletter** | Build `/blog`, `/blog/category/[slug]`, `/blog/[slug]` (rendering from validated `content_json`), featured & related articles, search, `/api/newsletter` signup with honeypot + DB duplicate/rate check, clean empty states. | Visitors read published articles only; search, category filtering, related articles, and newsletter signup work against dev Supabase; zero fake/placeholder articles; WCAG 2.2 AA & responsive checks pass; `lint`, `tsc`, tests, `build` pass. |
| **M5: SEO, Analytics & Vercel Preview Verification** | Implement `/sitemap.ts`, `/robots.ts`, `/rss.xml`, unique metadata/canonical/OG tags on Next.js routes, GA4 integration, full Vercel Preview QA. | Sitemap/robots/RSS valid; OG & canonical tags verified; GA4 events firing when configured; full Preview checklist passes on Vercel Preview URL; `lint`, `tsc`, tests, `build` pass. |
| **M6 (Post-V1 / Separate Approval): Legacy Page Conversion & Asset Optimization** | Convert `public/legacy/index.html` and `public/legacy/register/register.html` to Next.js routes, optimize `instructor.png` / `favicon.png`, fix `#faq` / placeholder links, migrate registration backend from Google Apps Script if approved. | Identical content/UX/form parity verified on Preview; legacy `public/legacy/` retired only after verification. |

---

## 8. Resolved Decisions & Remaining Open Questions

### Resolved Decisions
- **Apps Script & Paystack testing:** Keep `/register/register.html` talking to Apps Script as-is through V1. Do not submit live Paystack charges during testing.
- **Legacy copy & links:** Leave the brand text mismatch (`register/register.html`) and footer `Blog` link unchanged during M1; handle them in separate later commits.
- **Rate limiting:** Rely on Supabase Auth built-in rate limits for login; use a honeypot field + DB check for `/api/newsletter`.
- **Uploads (M3b):** Cap uploads at ~4 MB through `/api/admin/upload` (within Vercel's request body limit).
- **Image optimization:** Compress `instructor.png` after M1 in its own separate commit.
- **M2 schema & auth notes:** Make the `media` table admin-only (`is_admin()`); define how the admin `profiles` row is created (`auth.users` trigger creates default `'reader'` row + owner-only SQL bootstrap promotes the admin user).

### Remaining Unverified / Open Questions
1. **Google Apps Script (`Code.gs`) Paystack verification:** Confirm when convenient that `Code.gs` verifies Paystack payments server-side with a Paystack secret key (`sk_*`) against Paystack's verification API.
2. **Data collection from users aged 13+:** Confirm any privacy policy, parental-consent, or data-retention requirements for registrants aged 13–17 before `M6` converts `register/register.html`.
3. **Vercel & Supabase Setup (Unverified from repo):**
   - Development Supabase project availability before `M2`.
   - Vercel project settings (existing production Vercel project stays untouched on `Other` preset; new separate Next.js Vercel migration project created with no custom domain and own env vars; `atrick-tech-academy.com` -> `www.atrick-tech-academy.com` DNS/domain repointed only at launch).
   - GA4 Measurement ID (`G-...`) before `M5`.
