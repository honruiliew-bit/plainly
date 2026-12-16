# Plainly

Financial news, explained like you are a person.

Plainly is a learning tool for the news. It turns finance and world headlines into what happened, how it works and who it affects, and teaches the economic idea behind each story.

## What's in the app

- **Home**: a daily briefing written around one idea, with the three stories that teach it. Readers with a profile get one written for them; everyone else gets the general one.
- **All stories**: Finance (Your money, Markets, Tech & AI, Business) and World (Regulators, Trade & tariffs, Tech & security, Public money, Energy, Elections & conflict). Each section leads with what matters most, and a Region filter narrows to the Americas, Europe or Asia.
- **Ideas**: a fixed list of 40 ideas (`backend/ideas.json`), each a short lesson with a worked example and a quiz, plus an A to Z index. Every story is matched to one of them.
- **Explain**: paste any headline, article or link and get it explained.
- **Account**: guests see Sign up free. Saved stories and the profile appear in the account menu once a reader has made a profile.

## Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 14 (App Router), TypeScript, Tailwind |
| Backend | FastAPI, Python |
| AI | Claude via the Anthropic API (forced tool call for structured output) |
| Auth + DB | Supabase |
| Scheduling | Built-in loop in the backend; Tower (`POST /refresh`) as an optional backup |
| Hosting | Planned: Vercel (frontend), Railway (backend). Not deployed yet |

## How it works

- The backend refreshes itself at 7:00, 13:00 and 19:00 in each US time zone (`REFRESH_TIMES`, `REFRESH_TZ`), 12 times a day, so readers see fresh stories at their own morning, afternoon and evening. The day's 180 stories (`STORIES_PER_DAY`) are split across those refreshes. Each refresh reads every story from the last 24 hours, India stories and repeats of one event are dropped (headlines sharing most words or the same figure), events already published that day are skipped, one cheap Claude call picks the ones that matter most, no source gets more than 4, and only those get a card. The rest are stored as `skip`. A restart only refreshes if a scheduled time was missed. It pulls about 65 feeds and 4 search APIs (see below), writes a quick card for each new story with Claude, and stores it in `explainers`. Each card names its idea, importance (1 to 5), region and, for World stories, its section. Non-finance stories are stored as `skip` so they are never checked again.
- Each reader's briefing is written once a day (`GET /briefing`) and cached. `GET /ideas` serves the idea list.
- Opening a story writes its full deep dive once (`POST /deepdive`) and caches it for everyone. Pasted text or links (`POST /explain`) produce a deep dive straight away and are saved to the user's Saved tab.
- `POST /ask` answers follow-up questions about a deep dive.
- After 7am New York time (`BRIEF_HOUR_UTC=11`) the backend writes one daily brief from the last 36 hours of stories. `GET /brief` serves it.
- Users can save deep dives (`/save`, `/unsave`, `GET /saved`).
- `POST /refresh` and `POST /brief/generate` (guarded by `X-Cron-Secret`) trigger the same jobs by hand. The Tower job in `tower/` is an optional daily backup.
- Set `AUTO_REFRESH=0` to turn the built-in loop off.

## News sources

All in `backend/feeds.py`. No scraping: only RSS feeds, official releases and licensed APIs.

About 70 feeds and 800 stories a pull. Each feed gives its newest 12.

| Kind | Sources |
|---|---|
| US everyday money | CNBC (personal finance, real estate), NYT (Your Money, real estate), Washington Post, CBS MoneyWatch, Fox Business, Kiplinger, NerdWallet, HousingWire, Mortgage News Daily, Calculated Risk, Axios |
| US business and economy | CNBC, MarketWatch, NYT, NPR |
| US official | Federal Reserve, CFPB, EIA, US Census, USTR. Cards use the full release text |
| World | BBC, NYT World, NPR World, Sky News, Al Jazeera, Foreign Policy, The Conversation, Politico, Rest of World, WTO |
| Europe | BBC Business, ECB, Bank of England, DW, Euronews, Politico Europe, European Commission, Irish Times, Sky News Business, The Local Germany, Le Monde, France 24 |
| Asia-Pacific | CNA, SCMP, Japan Times, Nikkei Asia, Straits Times, Business Times, The Diplomat, Hong Kong Free Press, Bangkok Post, ABC Australia |
| The Guardian | With `GUARDIAN_API_KEY` set, full article text from the Guardian Open Platform (free developer key, non-commercial use). Without it, the Guardian RSS feed |
| Search APIs | GNews, NewsData.io, Marketaux and Finnhub, each with its own key. Queries on US money topics, Europe, Asia and world news, at most every 4 hours to stay inside each free daily limit |
| US figures | FRED (mortgage rate, Fed rate, credit card rate, prices, groceries, rent, gas, unemployment, pay). Fetched every 6 hours and given to the card writer so notes can quote a real, dated number |

Dropped because they refuse automated requests or have no working feed: BLS, Yahoo Finance, RNZ, Marketplace, Bankrate. Most feeds are free for personal use only: check each publisher's terms before earning money.

## Setup

1. Create a Supabase project. Copy the URL, anon key and service role key.
2. Run `supabase/migrations/001_explainers.sql`, then `002_brief_and_skip.sql`, then `003_saved_items.sql`, then `004_profiles.sql` in the Supabase SQL editor, in that order.
3. `cp frontend/.env.local.example frontend/.env.local` and fill it in.
4. `cp backend/.env.example backend/.env` and fill it in. You need an `ANTHROPIC_API_KEY` and a `CRON_SECRET` (any long random string). `GUARDIAN_API_KEY` is optional: get one at https://open-platform.theguardian.com/access/.
5. Backend: `cd backend && pip install -r requirements.txt && uvicorn main:app --reload`
6. Frontend: `cd frontend && npm install && npm run dev`
7. The feed fills itself a few seconds after the backend starts. To force it: `curl -X POST localhost:8000/refresh -H "X-Cron-Secret: <your secret>"`. To force today's brief: `curl -X POST "localhost:8000/brief/generate?force=true" -H "X-Cron-Secret: <your secret>"`
8. Open http://localhost:3000/dashboard and try Home, All stories, Ideas and Explain.
9. Tests: `cd backend && pip install -r requirements-dev.txt && pytest`

In Supabase Auth settings, turn off "Confirm email" for the demo so sign-up logs in immediately.

## Working on the code

- Work happens on the `dev` branch. Commit and push there.
- `main` is protected: nobody can push to it directly, admins included. To update it, open a pull request from `dev` to `main` and merge it: `gh pr create --base main --head dev`.
- Each merged pull request is one update to `main`. To see them all: `gh pr list --base main --state merged`, or the Pull requests tab on GitHub (filter: closed).

## Deploying

On hold for now. When it's time:

1. Merge `dev` into `main` with a pull request. Deploy from `main`.
2. Railway: new project from the repo, root directory `backend`. Set `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `ANTHROPIC_API_KEY`, `CRON_SECRET`, `GUARDIAN_API_KEY`, `FRONTEND_URL` (fill after step 3). Health check is `/health`.
3. Vercel: import the repo, root directory `frontend`. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_API_URL` (the Railway URL). Project name must start with `plainly` for the CORS regex, or add your domain to `allow_origins` in `backend/main.py`.
4. Set `FRONTEND_URL` on Railway to the Vercel URL.
5. The Railway backend refreshes itself. Keep it always on (no sleeping) so the loop keeps running. `tower deploy` is optional.

## Notes

- Explanations are AI generated from headline and summary text, or the full article where a source provides it. The UI says so and says they are not financial advice.
- The model defaults to `claude-haiku-4-5` for speed and cost. Change `ANTHROPIC_MODEL` to upgrade, and update `PRICE_IN_PER_MTOK` and `PRICE_OUT_PER_MTOK` to match. `DAILY_CLAUDE_USD` (default 5) stops all Claude calls for the rest of the UTC day once reached.
- Some RSS feeds block server IPs now and then. Failures are skipped silently, so check the `/refresh` response counts if the feed stays empty.
