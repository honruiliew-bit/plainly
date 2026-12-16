# Plainly handover

Everything needed to pick Plainly back up in Claude Code: the idea, how it works, where things live, what is broken, and what to build next.

Source of truth: https://github.com/honruiliew-bit/plainly at commit `b1e84a0` (Sep 26, 2026). The copy in `Documents/Claude/Projects/Hackathons/plainly` matches it file for file. Nothing has been committed since.

---

## 1. What Plainly is

**One line:** Financial news, explained like you are a person.

**The problem.** Financial news assumes you already know what bond yields, rate holds and core inflation mean. Most people don't, so they skip the stories that move their rent, loans, savings and job. The gap is not access to the news. It is the explanation: the mechanism, how it reaches everyday life, and why this reader should care.

**The answer.** Plainly rewrites every finance headline into three parts:
1. **What happened**, in plain words.
2. **How it works**: the concept underneath (for example demand-pull vs cost-push inflation), taught as a framework.
3. **How it affects you**: who gains, who loses, and, with a short profile, how it reaches your own situation.

**Who it is for.** People with no finance background who want to understand the economy they live in: students, early-career workers, renters, first-time savers.

**Product principles**
- Deep-dive explainers, not quizzes or lessons. Magazine explainer, not textbook.
- Facts about the event come only from the source text. General economics fills in how things work. Gaps are stated, never invented ("Not in the story").
- Information, never advice. No buy, sell, refinance or switch.
- Low effort to run. The backend refreshes itself and writes the daily brief with no human in the loop.
- Education first, not profit.

**History**
- Sep 2026: built as a hackathon project (first commit Sep 26).
- Nov 2026: submitted to AccessED Hacks (education-access hackathon on Devpost).
- Dec 2026: placed in the top 9 submissions.
- Stated next steps: fresher articles from reputable news sources, refine the product, then launch on Product Hunt for validation.

---

## 2. Product tour

Landing page (`/`) is public. Everything else is behind Supabase email and password sign-in. After login, `/dashboard` shows one workspace with five tabs.

| Tab | What it does |
|---|---|
| **Brief** | One daily brief: a headline, the big picture, 4 to 6 stories with "what happened" and "why it matters to you", source links, and "watch next". Written once a day after 11:00 UTC. |
| **Feed** | Live cards from 13 finance RSS feeds, refreshed every 10 minutes, polled by the page every 60 seconds. Each card shows the original headline struck through, a plain headline, a TL;DR, two impact lines and a link to the original. Topic filter chips. "For you" or "Latest" sort. |
| **Explain** | Paste a headline, article text, a question or a link. Returns a full deep dive and saves it to Saved. 15 per hour. |
| **Saved** | Saved deep dives, newest first. |
| **You** | "Your interests" (topic bars built from saves) and "Your situation", a short private profile used to tailor explanations. |

**Deep dive** (opens inside any card):
- "If you remember three things" (3 takeaways)
- "How this could affect you" (personal impact, if a profile exists; otherwise a prompt to add one)
- 5 to 6 sections, 90 to 170 words each, with worked examples in round numbers
- "What it means for you" (2 to 4 groups, each marked Helps, Hurts, Mixed or Unclear)
- "Jargon, decoded" (up to 5 terms)
- "Not in the story" (what the source does not say)
- "Still unclear? Ask." (3 suggested follow-up questions plus a free-text box, answered by Claude)

**For you ranking.** Each feed item scores `2 * w + 1 / (1 + age_hours / 12)`, where `w` is the share of your saved items in that story's topic. Matching stories get a "Your interests" tag.

**Embed widget.** Built but not linked anywhere on purpose (decision: no embed for now). `/embed` is a public, read-only mini feed. `public/embed.js` drops it into any page as a self-resizing iframe:
```html
<div data-plainly data-limit="5"></div>
<script src="https://YOUR-SITE/embed.js" async></script>
```

---

## 3. Stack

| Layer | Tool | Notes |
|---|---|---|
| Frontend | Next.js 14 App Router, React 18, TypeScript, Tailwind 3.4 | `frontend/` |
| Fonts | Fraunces (display), Instrument Sans (body) via `next/font/google` | Needs network at build time |
| Auth | Supabase Auth (email and password), `@supabase/ssr` cookies | Middleware guards routes |
| Backend | FastAPI 0.111, Uvicorn, httpx, python-jose | `backend/` |
| Database | Supabase Postgres, reached through PostgREST with the service key | RLS on, no policies |
| AI | Anthropic Python SDK, default model `claude-haiku-4-5` | Forced tool calls for structured output |
| Scheduling | In-process asyncio loop. Optional Tower job as a backup. | `tower/` |
| Hosting (planned) | Vercel (frontend), Railway (backend) | `railway.json`, `Procfile` |

---

## 4. Repo map

```
README.md                    Setup and deploy notes (missing migration 004, see Known issues)
backend/
  main.py                    FastAPI app: CORS, JWT auth, rate limits, all routes, refresh loop, daily brief
  explain.py                 Every Claude call: prompts, tool schemas, model, LESSON_VERSION
  feeds.py                   RSS list and parser, article text fetcher with SSRF guard, key_for() hashing
  store.py                   Tiny PostgREST client: select, upsert, delete (service key)
  requirements.txt
  .env.example               SUPABASE_URL, SUPABASE_SERVICE_KEY, FRONTEND_URL, ANTHROPIC_API_KEY,
                             ANTHROPIC_MODEL, CRON_SECRET
  Procfile, railway.json     Railway start command and /health check
frontend/
  src/app/page.tsx           Landing page (before and after example card, 3-step "how it works")
  src/app/login, signup      Supabase email and password forms
  src/app/dashboard/page.tsx Server component: checks session, renders Workspace
  src/app/embed/page.tsx     Public widget (no login)
  src/app/globals.css        Noise background, .hl marker highlight, .press, .rise, .skeleton
  src/app/layout.tsx         Fonts, metadata, theme color
  src/components/
    Workspace.tsx            Tabs plus Feed, Explain and Saved views, save toggling, profile context
    ExplainCard.tsx          The card. Opens the deep dive (calls /deepdive the first time)
    DeepDive.tsx             Takeaways, sections, impact, jargon, unknowns, follow-up Q&A
    PersonalImpact.tsx       Calls /personal when a profile exists
    ProfileView.tsx          "You" tab: interests bars and the profile form
    BriefView.tsx            Daily brief
    Rich.tsx                 Renders paragraphs and **bold** without injecting HTML
    Logo.tsx, SignOutButton.tsx
  src/lib/
    api.ts                   apiFetch: adds the Supabase access token as a Bearer header
    publicApi.ts             Unauthenticated fetch for the widget
    types.ts                 Item, Explanation, Brief, Profile types, timeAgo, readMinutes
    profileContext.tsx       Shares the profile across components
    supabase/                Browser, server and middleware clients
  src/middleware.ts          Public paths: /, /login, /signup, /embed. Everything else redirects to /login.
  public/embed.js            Widget loader
  public/favicon.svg         Ink rounded square, cream "P", vermilion dot
supabase/migrations/         001 to 004, run in order
tower/                       Optional daily backup job (Towerfile plus task.py)
```

Outside git but in the Mac folder:
- `backend/.env`, `frontend/.env.local`: real keys. Gitignored. Copy them by hand.
- `_to_delete/`: `Lesson.tsx` (old quiz-style lessons, dropped) and `EmbedPanel.tsx` (embed UI, dropped). Gitignored.
- `plainly-thumbnail.png`: Devpost thumbnail (1200x800).
- `../plainly-gallery/`: 7 screenshots from Sep 26.

---

## 5. Running it locally

```bash
# 1. Supabase: create a project, then run in the SQL editor, in order:
#    001_explainers.sql, 002_brief_and_skip.sql, 003_saved_items.sql, 004_profiles.sql
#    Auth settings: turn off "Confirm email" so sign-up logs in at once.

# 2. Backend
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env            # fill SUPABASE_URL, SUPABASE_SERVICE_KEY, ANTHROPIC_API_KEY, CRON_SECRET
uvicorn main:app --reload       # http://localhost:8000, feed starts filling after about 5 seconds

# 3. Frontend
cd frontend
npm install
cp .env.local.example .env.local   # NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, NEXT_PUBLIC_API_URL
npm run dev                        # http://localhost:3000

# Force jobs by hand
curl -X POST localhost:8000/refresh -H "X-Cron-Secret: <secret>"
curl -X POST "localhost:8000/brief/generate?force=true" -H "X-Cron-Secret: <secret>"
```

Backend env switches:

| Variable | Default | Effect |
|---|---|---|
| `ANTHROPIC_MODEL` | `claude-haiku-4-5` | Model for every call. Upgrade here. |
| `REFRESH_MINUTES` | `10` | Refresh loop interval |
| `BRIEF_HOUR_UTC` | `11` | Brief is written after this hour (7am New York in summer, 6am in winter) |
| `AUTO_REFRESH` | `1` | `0` turns the in-process loop off |
| `FRONTEND_URL` | `http://localhost:3000` | CORS allow list, comma separated |
| `CRON_SECRET` | none | Guards `/refresh` and `/brief/generate` |

Checked on Dec 15, 2026: `tsc --noEmit` passes and the backend compiles. There are no tests and no ESLint config yet.

---

## 6. Deploying

1. **Railway** (backend): new project from the repo, root `backend`. Set `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `ANTHROPIC_API_KEY`, `CRON_SECRET`, `FRONTEND_URL`. Health check `/health`. Keep it always on with one replica, because the refresh loop, rate limits and refresh lock all live in process memory.
2. **Vercel** (frontend): import the repo, root `frontend`. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_API_URL`. The Vercel project name must start with `plainly` to match the CORS regex `https://plainly-.*\.vercel\.app`, or add the domain to `FRONTEND_URL`.
3. Set `FRONTEND_URL` on Railway to the Vercel URL.
4. Optional: `tower deploy` from `tower/` for a daily 11:15 UTC backup call to `/refresh` and `/brief/generate`.

The live URLs are not recorded in the repo. Both local env files point at localhost.

---

## 7. How it works

### Pipeline

```
13 RSS feeds ──(every 10 min)──> run_refresh()
   up to 12 items per feed, dedupe by URL, newest first
   new keys only, max 40 per run, 6 Claude calls at a time
        │
        ├─ card_text()  ──> is_financial = false ──> stored as kind "skip" (never checked again)
        └─ card_text()  ──> stored as kind "feed": plain_headline, tldr, mechanism, impact, topic
                            plus source_text = "headline. RSS summary" (max 3000 chars)

User opens a card ──> POST /deepdive
   first open anywhere: explain_text(title, source_text) writes sections, takeaways,
   follow_ups, jargon, unknowns, merged into the same row, cached for everyone

User pastes in Explain ──> POST /explain ──> explain_text() ──> kind "custom" row

Deep dive + profile ──> POST /personal ──> personal_impact() ──> cached per user, story and profile hash

After 11:00 UTC, once a day ──> make_brief()
   feed stories from the last 36 hours (needs at least 5, uses up to 40)
   brief_text() picks 4 to 6, maps story numbers back to source links (max 3 per item)
   stored as kind "brief", key brief-YYYY-MM-DD
```

### Keys and caching
- Feed key: `sha256("v3|" + url)[:32]`. Custom key: `sha256("v3|" + title + "|" + text[:4000])[:32]`. The same paste by two users costs one Claude call.
- `LESSON_VERSION = 3` in `explain.py` is stamped on every payload as `lesson_v`. Feed, saved and brief queries filter on it. Bumping it changes every key and hides all old rows. That forces a full rebuild, and existing Saved items disappear from view. Bump it only when the payload format changes.
- Personal impact is cached on `(user_id, key)` with a hash of the profile. Editing the profile regenerates it.

### Auth
- The frontend signs in with Supabase and sends the access token as `Authorization: Bearer`.
- The backend verifies it against Supabase's public JWKS (`/auth/v1/.well-known/jwks.json`), audience `authenticated`. No shared secret. The JWKS is cached for the life of the process.
- The backend reads and writes Postgres with the service key. RLS is on with no policies, so the anon key can't touch any table.

### Rate limits (in memory, per process)

| Route | Limit |
|---|---|
| `/explain` | 15 per user per hour |
| `/deepdive` (only when it calls Claude) | 20 per user per hour |
| `/ask` | 30 per user per hour |
| `/personal` (only when it calls Claude) | 30 per user per hour |
| `/public/feed` | 60 per IP per minute |

### Article fetching (`feeds.fetch_article_text`)
Only http and https. It resolves the host and refuses private, loopback, link-local, reserved and multicast IPs, and follows one redirect after re-checking. It pulls `<title>` and all `<p>` text over 40 characters, and needs at least 200 characters. Paywalled sites (Reuters, WSJ, Bloomberg) usually block it, and the UI asks the user to paste the text instead.

---

## 8. Data model

All tables are in `public`. RLS is enabled on all of them with no policies.

| Table | Columns | Notes |
|---|---|---|
| `explainers` | `key` (pk), `kind` (`feed`, `custom`, `brief`, `skip`), `title`, `source`, `url`, `published_at`, `payload` jsonb, `user_id`, `created_at` | One table for feed cards, pasted explainers, daily briefs and skipped stories |
| `saved_items` | `user_id`, `key`, `created_at`. PK `(user_id, key)` | Cascades on user or explainer delete |
| `profiles` | `user_id` (pk), `data` jsonb, `updated_at` | Housing, debts, savings, work, location, notes |
| `personal_impacts` | `user_id`, `key`, `phash`, `payload`, `created_at`. PK `(user_id, key)` | Cache of tailored write-ups |

`payload` for a feed or custom row: `is_financial, topic, plain_headline, tldr, mechanism, impact[{who, effect, direction}], sections[{heading, body, example}], takeaways[3], follow_ups[3], jargon[{term, meaning}], unknowns, lesson_v`, plus `source_text` on feed rows.

Topic enum: `rates, inflation, jobs, markets, housing, companies, policy, crypto, other`.

Profile values: housing `rent | own_mortgage | own_outright | family | other`; debts any of `student | car | credit_card | personal | none`; savings `none | small | months | substantial`; work `student | employed | self_employed | retired | between_jobs`; location max 80 characters; notes max 200 characters.

---

## 9. API

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/health` | none | Health check |
| GET | `/me` | user | Token claims |
| GET | `/feed?limit_n=&topic=&sort=latest\|foryou` | user | Feed cards (max 100) |
| GET | `/interests` | user | Topic counts from saves |
| GET, POST | `/profile` | user | Read or save the profile |
| POST | `/personal` `{id}` | user | Personal impact for one story |
| POST | `/explain` `{text}` or `{url}` | user | Deep dive from a paste or link |
| POST | `/deepdive` `{id}` | user | Write or fetch a feed story's deep dive |
| POST | `/ask` `{id, question, history}` | user | Follow-up answer (history max 6, last 3 used) |
| GET | `/saved` | user | Saved items (max 100) |
| POST | `/save`, `/unsave` `{id}` | user | Save needs a written deep dive |
| GET | `/brief` | user | Latest daily brief |
| GET | `/public/feed?limit_n=` | none | Widget feed (max 12) |
| POST | `/refresh?max_new=` | `X-Cron-Secret` | Run a refresh now |
| POST | `/brief/generate?force=` | `X-Cron-Secret` | Write today's brief now |

Errors come back as `{"detail": "..."}`. The frontend pulls `detail` out of the error string and shows it.

---

## 10. The AI layer (`backend/explain.py`)

Every call that returns structure uses a forced tool call (`tool_choice: {type: "tool", name: ...}`), so the output always matches the schema.

| Function | Prompt | Tool | Max tokens | Used by |
|---|---|---|---|---|
| `card_text` | `CARD_SYSTEM` | `card` | 900 | Refresh loop, one per new RSS item |
| `explain_text` | `SYSTEM` | `deep_dive` | 5000 | `/explain`, `/deepdive` |
| `answer_followup` | `ASK_SYSTEM` | none (text) | 600 | `/ask` |
| `brief_text` | `BRIEF_SYSTEM` | `brief` | 2500 | Daily brief |
| `personal_impact` | `PERSONAL_SYSTEM` | `personal` | 900 | `/personal` |

Rules shared by every prompt: facts about the event only from the given text, general economics allowed for mechanisms, no buy or sell advice, no hype, no filler, no em dashes. User text and profiles are treated as data, not instructions.

The deep-dive arc that `SYSTEM` asks for: what is happening, the key idea underneath with its framework, the causes, how it travels into everyday life (cause, then effect, then your wallet), who gains and who loses, and what would change the picture. Headings must be specific ("Two ways prices can run away"), never generic. At least three sections carry an example with round numbers.

Cost drivers: one card call per new finance story (around 40 per run at most), one deep dive per story on first open, one per paste, and one personal impact per user and story.

---

## 11. Design system

Direction: a cream newsprint page with ink type and a yellow highlighter. Calm and editorial.

**Tokens** (`tailwind.config.ts`)

| Token | Hex | Use |
|---|---|---|
| `paper` | `#F5F0E6` | Page background, with a subtle SVG noise layer |
| `card` | `#FBF8F1` | Cards and panels |
| `ink` | `#16130E` | Text, primary buttons, active chips |
| `mute` | `#6B6558` | Secondary text |
| `line` | `#DDD5C4` | Borders and dividers |
| `marker` | `#F6D94E` | Highlighter behind plain headlines (`.hl`), example blocks, personal-impact panel |
| `vermilion` | `#E5432A` | Brand accent: "ly" in the logo, primary CTA, numbering, labels |
| `good` / `bad` / `mixed` | `#2F7D4F` / `#C2362B` / `#B7791F` | Impact direction dots (Helps, Hurts, Mixed). Unclear uses `mute`. |

**Type.** Fraunces for headlines and numbers (`font-display`). Instrument Sans for body. Body copy runs 15 to 16px with line-height around 1.7. Small labels are 11px uppercase with 0.14em tracking.

**Patterns**
- The signature move: the original headline struck through in `mute`, with the plain headline below it under a marker highlight.
- Cards: `bg-card border border-line rounded-2xl`, with a staggered `.rise` entrance on first paint only.
- Buttons are pills (`rounded-full`). Ink for primary actions, vermilion for the main CTA, outline for secondary. `.press` scales to 0.97 on tap.
- Skeletons shimmer while Claude writes. The UI states the wait ("About 15 seconds the first time").
- Copy voice: plain, short, specific, no em dashes. Every AI surface carries "Not financial advice".

---

## 12. Known issues and gaps

Found while reading the code for this handover. Ordered by impact.

1. **New Explain results do not stay in Saved.** `/explain` writes `saved_items` only on a cache hit. A brand-new explainer shows in Saved for the session (added client-side) and is gone after a reload. Fix: upsert `saved_items` after creating the row in `main.py`.
2. **The README skips migration 004.** Setup lists 001 to 003 only. Without `004_profiles.sql`, `/profile` and `/personal` fail.
3. **Deep dives only see the headline and RSS summary.** Feed deep dives are written from `source_text` (title plus a short summary), so they lean on general concepts and "Not in the story". This is the main limit on quality and freshness.
4. **Login is required for everything** except the landing page and widget. There is no guest mode, no public story page and no shareable link. This blocks judges, Product Hunt visitors and SEO.
5. **API key logging.** `explain.client()` prints the key's length and first 7 characters on startup. Remove it before launch.
6. **Single-process assumptions.** Rate limits, the refresh lock and the refresh loop are in memory. More than one replica double-runs the loop and splits the limits. A restart resets the limits.
7. **JWKS is cached forever.** If Supabase rotates signing keys, every request fails with 401 until a restart. Also, a project on legacy HS256 secrets publishes no JWKS keys, and auth will always fail.
8. **Bumping `LESSON_VERSION` hides all saved items** and regenerates the whole feed.
9. **No retention.** `feed` and `skip` rows grow forever.
10. **The topic chips miss `crypto` and `other`**, which the model can return.
11. **RSS failures are silent.** A dead feed just returns nothing. Check the `/refresh` counts.
12. **No tests, no lint config, no CI.** `next lint` stops at the setup prompt.
13. **No accessibility pass yet.** Tabs use `role="tab"` without arrow-key handling, and there are no reading-level options, read-aloud or translation.

---

## 13. What to build next

**Stated direction**
1. Fresher articles from reputable news sources.
2. Refine the product.
3. Launch on Product Hunt for validation.

**Suggested work for each** (proposals, not decisions)

*Fresher, more reputable sources*
- Audit the 13 feeds (`feeds.FEEDS`): drop stale ones, and add central banks, statistics offices and wire services that publish RSS.
- Group the same story from several outlets into one card with multiple source links.
- Where terms allow, fetch the article body for the deep dive instead of only the RSS summary. Or use a licensed news API.
- Show "updated X minutes ago" per story, and send old stories to an archive.

*Refine*
- Fix known issues 1, 2 and 5 first.
- Guest mode: a read-only Feed and Brief without login. Keep login for Explain, Saved and You.
- Public story pages (`/s/[key]`) with Open Graph images, so a deep dive can be shared and indexed.
- Accessibility and reading options: a reading-level switch, tap-to-define jargon inside the text, read-aloud, translations, and keyboard support for the tabs.
- Upgrade `ANTHROPIC_MODEL` and compare deep-dive quality on 10 fixed stories.
- Add a small test suite (prompt-schema checks, `/explain` caching, the saved bug) and GitHub Actions.

*Product Hunt launch*
- A landing page with a live sample deep dive, not just a static card.
- The daily brief by email. This matches the original newsletter idea and is the easiest habit loop.
- Basic analytics (signups, deep dives opened, follow-ups asked, saves).
- Cost guardrails: a daily Claude spend cap, and an alert when refresh fails.

---

## 14. Picking it up in Claude Code

1. **Clone fresh, outside iCloud.** The Hackathons folder is in Documents, which iCloud syncs and evicts. Reads can fail with "Resource deadlock avoided". Use something like:
   ```bash
   git clone https://github.com/honruiliew-bit/plainly ~/code/plainly
   cp ~/Documents/Claude/Projects/Hackathons/plainly/backend/.env ~/code/plainly/backend/.env
   cp ~/Documents/Claude/Projects/Hackathons/plainly/frontend/.env.local ~/code/plainly/frontend/.env.local
   ```
2. **Put this file in the repo root** as `HANDOVER.md`, and add a short `CLAUDE.md`:
   ```markdown
   # Plainly
   Read HANDOVER.md first.
   - Backend: FastAPI in backend/, all Claude calls in explain.py (forced tool calls). Bump LESSON_VERSION only when the payload format changes.
   - Frontend: Next.js 14 App Router in frontend/. Tokens in tailwind.config.ts. Keep the cream, ink, marker and vermilion look.
   - Copy rules: plain words, no em dashes, no filler, never financial advice.
   - Never commit .env files. Run `npx tsc --noEmit` in frontend before finishing.
   ```
3. **A good first prompt:** "Read HANDOVER.md. Fix known issues 1, 2 and 5, then add guest mode for Feed and Brief. Show me the plan before you code."
