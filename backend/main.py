import asyncio
import copy
import hashlib
import json
import os
import time
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from typing import Literal
from zoneinfo import ZoneInfo
from collections import defaultdict, deque

import httpx
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, Header, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt
from pydantic import BaseModel, Field

load_dotenv()

import explain as ex  # noqa: E402  (after load_dotenv so env is set)
import figures  # noqa: E402
import feeds  # noqa: E402
import store  # noqa: E402

SUPABASE_URL = os.getenv("SUPABASE_URL", "")
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:3000")
CRON_SECRET = os.getenv("CRON_SECRET", "")
# Morning, afternoon and evening in each reader time zone (HH:MM local). The day's stories are split across them,
# so more zones means more, smaller refreshes at the same cost.
REFRESH_TIMES = [tuple(map(int, t.split(":"))) for t in os.getenv("REFRESH_TIMES", "07:00,13:00,19:00").split(",")]
REFRESH_ZONES = [ZoneInfo(z.strip()) for z in os.getenv(
    "REFRESH_TZ", "America/New_York,America/Chicago,America/Denver,America/Los_Angeles").split(",")]
STORIES_PER_DAY = int(os.getenv("STORIES_PER_DAY", "180"))


def per_refresh() -> int:
    return max(5, STORIES_PER_DAY // (len(REFRESH_TIMES) * len(REFRESH_ZONES)))
BRIEF_HOUR_UTC = int(os.getenv("BRIEF_HOUR_UTC", "11"))  # 11 UTC = 7am New York (summer)
AUTO_REFRESH = os.getenv("AUTO_REFRESH", "1") == "1"


@asynccontextmanager
async def lifespan(app: FastAPI):
    task = asyncio.create_task(auto_loop()) if AUTO_REFRESH and SUPABASE_URL else None
    yield
    if task:
        task.cancel()


app = FastAPI(title="Plainly", lifespan=lifespan)


# ── CORS ──────────────────────────────────────────────────────────────────────
# Vercel gives every branch/PR its own preview URL (project-git-branch-team.vercel.app).
# The regex covers those automatically so you don't hand-edit CORS after every push.
app.add_middleware(
    CORSMiddleware,
    allow_origins=[u.strip().rstrip("/") for u in FRONTEND_URL.split(",") if u.strip()],
    allow_origin_regex=r"https://plainly-.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Auth ──────────────────────────────────────────────────────────────────────
# Verifies the Supabase-issued JWT the frontend sends as a Bearer token.
# No secret shared between frontend and backend: fetches Supabase's public JWKS
# once and caches it.
security = HTTPBearer(auto_error=False)
_jwks_cache = None


async def get_jwks():
    global _jwks_cache
    if _jwks_cache is None:
        async with httpx.AsyncClient() as client:
            res = await client.get(f"{SUPABASE_URL}/auth/v1/.well-known/jwks.json")
            _jwks_cache = res.json()
    return _jwks_cache


async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    if not credentials:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")
    token = credentials.credentials
    try:
        jwks = await get_jwks()
        last_error = None
        for key in jwks.get("keys", []):
            try:
                return jwt.decode(token, key, algorithms=["RS256", "ES256", "HS256"], audience="authenticated")
            except JWTError as e:
                last_error = e
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(last_error))
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e))


optional_security = HTTPBearer(auto_error=False)


async def optional_user(credentials: HTTPAuthorizationCredentials = Depends(optional_security)):
    """None for guests. A bad token is still a 401, so a stale session is not silently treated as a guest."""
    return await get_current_user(credentials) if credentials else None


# ── Rate limits (in memory, per process) ──────────────────────────────────────
_hits: dict[str, deque] = defaultdict(deque)


def limit(bucket: str, max_calls: int, window: int, detail: str = "Slow down. Try again in a few minutes."):
    now = time.time()
    q = _hits[bucket]
    while q and q[0] < now - window:
        q.popleft()
    if len(q) >= max_calls:
        raise HTTPException(status_code=429, detail=detail)
    q.append(now)


# ── Helpers ───────────────────────────────────────────────────────────────────
def shape(row: dict) -> dict:
    payload = copy.deepcopy(row["payload"])
    return {
        "id": row["key"],
        "kind": row["kind"],
        "title": row["title"],
        "source": row.get("source"),
        "url": row.get("url"),
        "published_at": row.get("published_at"),
        "created_at": row.get("created_at"),
        "explanation": payload,
    }


OVER_BUDGET = "Plainly has written all it can for today. Stories already explained still open. New ones are back tomorrow."
V = f"v{ex.LESSON_VERSION}"
LESSON_FILTER = {"payload->>lesson_v": f"eq.{ex.LESSON_VERSION}"}


# ── Routes ────────────────────────────────────────────────────────────────────
@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/me")
async def get_me(user=Depends(get_current_user)):
    return {"id": user.get("sub"), "email": user.get("email"), "role": user.get("role")}


async def interest_counts(uid: str) -> dict[str, int]:
    """How many saved articles the user has per topic."""
    links = await store.select("saved_items", {"user_id": f"eq.{uid}", "select": "key", "limit": "200"})
    keys = [l["key"] for l in links]
    if not keys:
        return {}
    rows = await store.select("explainers", {"key": f"in.({','.join(keys)})", "select": "key,topic:payload->>topic"})
    counts: dict[str, int] = {}
    for r in rows:
        t = r.get("topic")
        if t:
            counts[t] = counts.get(t, 0) + 1
    return counts


@app.get("/feed")
async def feed(limit_n: int = 20, topic: str | None = None, sort: str = "latest", user=Depends(optional_user)):
    params = {"kind": "eq.feed", "order": "published_at.desc.nullslast", "limit": str(min(limit_n, 100)), **LESSON_FILTER}
    if topic:
        params["payload->>topic"] = f"eq.{topic}"
    rows = await store.select("explainers", params)
    items = [shape(r) for r in rows]
    if sort == "foryou" and user:
        counts = await interest_counts(user.get("sub"))
        total = sum(counts.values())
        if total:
            now = datetime.now(timezone.utc)

            def score(it: dict) -> float:
                w = counts.get(it["explanation"].get("topic"), 0) / total
                it["match"] = w > 0
                try:
                    age = (now - datetime.fromisoformat(it["published_at"].replace("Z", "+00:00"))).total_seconds() / 3600
                except Exception:
                    age = 48
                return 2 * w + 1 / (1 + age / 12)

            items.sort(key=score, reverse=True)
    return {"items": items}


@app.get("/interests")
async def interests(user=Depends(get_current_user)):
    counts = await interest_counts(user.get("sub"))
    topics = [{"topic": t, "count": c} for t, c in sorted(counts.items(), key=lambda x: -x[1])]
    return {"topics": topics, "total": sum(counts.values())}


class ProfileIn(BaseModel):
    housing: Literal["rent", "own_mortgage", "own_outright", "family", "other"]
    debts: list[Literal["student", "car", "credit_card", "personal", "none"]] = Field(default_factory=list, max_length=5)
    savings: Literal["none", "small", "months", "substantial"]
    work: Literal["student", "employed", "self_employed", "retired", "between_jobs"]
    location: str = Field(default="", max_length=80)
    notes: str = Field(default="", max_length=200)


@app.get("/profile")
async def get_profile(user=Depends(get_current_user)):
    rows = await store.select("profiles", {"user_id": f"eq.{user.get('sub')}", "limit": "1"})
    return {"profile": rows[0]["data"] if rows else None}


@app.post("/profile")
async def save_profile(body: ProfileIn, user=Depends(get_current_user)):
    data = body.model_dump()
    await store.upsert(
        "profiles",
        {"user_id": user.get("sub"), "data": data, "updated_at": datetime.now(timezone.utc).isoformat()},
        on_conflict="user_id",
    )
    return {"profile": data}


class PersonalIn(BaseModel):
    id: str = Field(max_length=64)


@app.post("/personal")
async def personal(body: PersonalIn, user=Depends(get_current_user)):
    """How this story could touch this specific user, based on their profile. Cached per user and story."""
    uid = user.get("sub")
    prof = await store.select("profiles", {"user_id": f"eq.{uid}", "limit": "1"})
    if not prof:
        raise HTTPException(400, "Add your situation in the You tab first.")
    profile = prof[0]["data"]
    phash = hashlib.sha256(json.dumps(profile, sort_keys=True).encode()).hexdigest()[:16]
    cached = await store.select("personal_impacts", {"user_id": f"eq.{uid}", "key": f"eq.{body.id}", "limit": "1"})
    if cached and cached[0]["phash"] == phash:
        return {"personal": cached[0]["payload"]}
    rows = await store.select("explainers", {"key": f"eq.{body.id}", "limit": "1"})
    if not rows:
        raise HTTPException(404, "Story not found.")
    limit(f"pers:{uid}", 30, 3600)
    try:
        payload = await ex.personal_impact(rows[0]["payload"], rows[0]["title"], profile)
    except ex.OverBudget:
        raise HTTPException(503, OVER_BUDGET)
    except Exception as e:
        print("[claude error]", repr(e), flush=True)
        raise HTTPException(502, "Could not tailor that just now. Try again.")
    await store.upsert("personal_impacts", {"user_id": uid, "key": body.id, "phash": phash, "payload": payload}, on_conflict="user_id,key")
    return {"personal": payload}


@app.get("/public/feed")
async def public_feed(request: Request, limit_n: int = 8):
    """No login. Read-only, cached rows only, used by the embed widget."""
    limit(f"pub:{request.client.host if request.client else 'x'}", 60, 60)
    params = {
        "kind": "eq.feed",
        "select": "key,kind,title,source,url,published_at,created_at,payload",
        "order": "published_at.desc.nullslast",
        "limit": str(min(limit_n, 12)),
        **LESSON_FILTER,
    }
    rows = await store.select("explainers", params)
    return {"items": [shape(r) for r in rows]}


class ExplainIn(BaseModel):
    text: str | None = Field(default=None, max_length=20000)
    url: str | None = Field(default=None, max_length=2000)


@app.post("/explain")
async def explain(body: ExplainIn, user=Depends(get_current_user)):
    uid = user.get("sub")
    limit(f"exp:{uid}", 15, 3600)
    text = (body.text or "").strip()
    url = (body.url or "").strip() or None
    if not text and not url:
        raise HTTPException(400, "Paste a headline, article text, or a link.")

    title = ""
    if url and not text:
        try:
            title, text = await feeds.fetch_article_text(url)
        except ValueError as e:
            raise HTTPException(422, str(e))
        except httpx.HTTPStatusError as e:
            if e.response.status_code in (401, 402, 403, 429):
                raise HTTPException(
                    422,
                    "That site blocks automatic reading (Reuters, WSJ and Bloomberg often do). Paste the article text instead.",
                )
            raise HTTPException(422, "Could not open that link. Paste the article text instead.")
        except Exception:
            raise HTTPException(422, "Could not open that link. Paste the article text instead.")
    elif len(text) < 300 and "\n" not in text:
        title, text = text, text  # a bare headline

    key = feeds.key_for(f"{V}|{title}|{text[:4000]}")
    hit = await store.select("explainers", {"key": f"eq.{key}", "limit": "1"})
    if hit:
        await store.upsert("saved_items", {"user_id": uid, "key": key}, on_conflict="user_id,key")
        return shape(hit[0])

    try:
        payload = await ex.explain_text(title, text)
        # Readers control this text, so a second check; if it fails, nothing is shown (fail closed).
        payload = ex.scrub(payload, frozenset(await ex.advice_in(payload)))
    except ex.OverBudget:
        raise HTTPException(503, OVER_BUDGET)
    except Exception as e:
        print("[claude error]", repr(e), flush=True)
        raise HTTPException(502, "The explainer is busy. Try again in a moment.")
    row = await store.upsert(
        "explainers",
        {
            "key": key,
            "kind": "custom",
            "title": title or text[:120],
            "url": url,
            "payload": payload,
            "user_id": uid,
        },
        on_conflict="key",
    )
    await store.upsert("saved_items", {"user_id": uid, "key": key}, on_conflict="user_id,key")
    return shape(row)


class AskIn(BaseModel):
    id: str = Field(max_length=64)
    question: str = Field(min_length=1, max_length=600)
    history: list[dict] = Field(default_factory=list, max_length=6)


@app.post("/ask")
async def ask(body: AskIn, user=Depends(get_current_user)):
    """Answers a follow-up question about an explainer."""
    limit(f"ask:{user.get('sub')}", 30, 3600)
    rows = await store.select("explainers", {"key": f"eq.{body.id}", "limit": "1"})
    if not rows:
        raise HTTPException(404, "Explainer not found.")
    try:
        answer = await ex.answer_followup(rows[0]["payload"], body.question.strip(), body.history)
    except ex.OverBudget:
        raise HTTPException(503, OVER_BUDGET)
    except Exception as e:
        print("[claude error]", repr(e), flush=True)
        raise HTTPException(502, "Could not answer just now. Try again.")
    return {"answer": answer}


class DeepIn(BaseModel):
    id: str = Field(max_length=64)


@app.post("/deepdive")
async def deepdive(body: DeepIn, request: Request, user=Depends(optional_user)):
    """Writes the full deep dive for a feed story the first time anyone opens it, then caches it."""
    rows = await store.select("explainers", {"key": f"eq.{body.id}", "limit": "1"})
    if not rows:
        raise HTTPException(404, "Story not found.")
    row = rows[0]
    if row["payload"].get("sections"):
        return shape(row)
    if user:
        limit(f"deep:{user.get('sub')}", 20, 3600)
    else:
        msg = "Guests can open a few new deep dives an hour. Sign up free to keep reading, or open one that is already written."
        limit(f"guest-deep:{request.client.host if request.client else 'x'}", 3, 3600, msg)
        limit("guest-deep-all", 30, 3600, msg)
    src = row["payload"].get("source_text") or row["title"]
    try:
        deep = await ex.explain_text(row["title"], src)
    except ex.OverBudget:
        raise HTTPException(503, OVER_BUDGET)
    except Exception as e:
        print("[claude error]", repr(e), flush=True)
        raise HTTPException(502, "The explainer is busy. Try again in a moment.")
    merged = dict(row["payload"])
    for k in ("sections", "takeaways", "follow_ups", "jargon", "unknowns"):
        merged[k] = deep.get(k, merged.get(k))
    saved_row = await store.upsert(
        "explainers",
        {**{k: row[k] for k in ("key", "kind", "title", "source", "url", "published_at")}, "payload": merged},
        on_conflict="key",
    )
    return shape(saved_row)


class SaveIn(BaseModel):
    id: str = Field(max_length=64)


@app.get("/saved")
async def saved(user=Depends(get_current_user)):
    """The user's saved articles, newest first."""
    links = await store.select(
        "saved_items", {"user_id": f"eq.{user.get('sub')}", "select": "key", "order": "created_at.desc", "limit": "100"}
    )
    keys = [l["key"] for l in links]
    if not keys:
        return {"items": []}
    rows = await store.select("explainers", {"key": f"in.({','.join(keys)})", **LESSON_FILTER})
    by_key = {r["key"]: r for r in rows}
    return {"items": [shape(by_key[k]) for k in keys if k in by_key]}


@app.post("/save")
async def save(body: SaveIn, user=Depends(get_current_user)):
    rows = await store.select("explainers", {"key": f"eq.{body.id}", "select": "key,payload", "limit": "1"})
    if not rows or not rows[0]["payload"].get("sections"):
        raise HTTPException(400, "Open the deep dive first, then save it.")
    await store.upsert("saved_items", {"user_id": user.get("sub"), "key": body.id}, on_conflict="user_id,key")
    return {"saved": True}


@app.post("/unsave")
async def unsave(body: SaveIn, user=Depends(get_current_user)):
    await store.delete("saved_items", {"user_id": f"eq.{user.get('sub')}", "key": f"eq.{body.id}"})
    return {"saved": False}


# ── Refresh + daily brief ──────────────────────────────────────────────────────
_refresh_lock = asyncio.Lock()


async def run_refresh(max_new: int | None = None) -> dict:
    """Pulls every source, has the editor pick the max_new stories that matter most from the last day,
    writes a card for each, and stores the rest as 'skip' so they are never looked at again."""
    if _refresh_lock.locked():
        return {"busy": True}
    max_new = max_new or per_refresh()
    async with _refresh_lock:
        items = await feeds.fetch_all()
        cutoff = (datetime.now(timezone.utc) - timedelta(hours=24)).isoformat()
        items = [i for i in items if not i["published_at"] or i["published_at"] >= cutoff]
        keyed = [(feeds.key_for(f"{V}|{i['url']}"), i) for i in items]
        keys = [k for k, _ in keyed]
        have: set[str] = set()
        for n in range(0, len(keys), 100):  # in batches: one long key list makes the URL too long for the database
            batch = await store.select("explainers", {"select": "key", "key": f"in.({','.join(keys[n:n + 100])})"})
            have |= {r["key"] for r in batch}
        new = [(k, i) for k, i in keyed if k not in have]
        # India is out of scope; repeats of one event and floods from one source are cut around the editor's pick.
        published = [r["title"] for r in await store.select(
            "explainers", {"kind": "eq.feed", "created_at": f"gte.{cutoff}", "select": "title", "limit": "1000"})]
        candidates = feeds.dedupe([dict(i, key=k) for k, i in new if not feeds.about_india(i["title"])], seen=published)
        if len(candidates) > max_new:
            try:
                picks = await ex.pick_stories(candidates, max_new + 30)
            except Exception as e:
                print("[refresh] pick failed, using newest:", repr(e), flush=True)
                picks = []
            candidates = [candidates[n] for n in picks] or candidates
        chosen = feeds.cap_per_source(feeds.dedupe(candidates), 4)[:max_new]
        todo = [(i["key"], i) for i in chosen]
        picked = {k for k, _ in todo}
        passed = [(k, i) for k, i in new if k not in picked]
        figs = await figures.latest() if todo else ""
        sem = asyncio.Semaphore(6)

        def base(key: str, i: dict) -> dict:
            return {"key": key, "title": i["title"], "source": i["source"], "url": i["url"], "published_at": i["published_at"]}

        async def build(key: str, i: dict) -> str:
            async with sem:
                body = i.get("text", "")
                if i["source"] in feeds.OFFICIAL:
                    try:
                        body = (await feeds.fetch_article_text(i["url"]))[1]
                    except Exception:
                        pass  # the RSS summary still makes a card
                try:
                    text = f"{i['title']}. {i['summary']} {body}".strip()[:4000]
                    payload = await ex.card_text(i["title"], text, figs)
                except Exception:
                    return "failed"
                if not payload.get("is_financial", True):
                    await store.upsert("explainers", {**base(key, i), "kind": "skip", "payload": {}}, on_conflict="key")
                    return "skipped"
                payload["source_text"] = text[:3000]
                await store.upsert("explainers", {**base(key, i), "kind": "feed", "payload": payload}, on_conflict="key")
                return "added"

        async def pass_over(key: str, i: dict) -> None:
            async with sem:
                await store.upsert("explainers", {**base(key, i), "kind": "skip", "payload": {}}, on_conflict="key")

        results = await asyncio.gather(*[build(k, i) for k, i in todo])
        await asyncio.gather(*[pass_over(k, i) for k, i in passed])
        return {
            "added": results.count("added"),
            "skipped": results.count("skipped") + len(passed),
            "failed": results.count("failed"),
            "seen": len(items),
        }


async def make_brief(force: bool = False) -> dict:
    now = datetime.now(timezone.utc)
    if now.hour < BRIEF_HOUR_UTC and not force:
        return {"status": "too early"}
    key = f"brief-{now.date().isoformat()}"
    if not force and await store.select("explainers", {"key": f"eq.{key}", "select": "key", "limit": "1"}):
        return {"status": "exists"}
    since = (now - timedelta(hours=36)).isoformat()
    rows = await store.select(
        "explainers",
        {"kind": "eq.feed", "published_at": f"gte.{since}", "order": "published_at.desc", "limit": "40", **LESSON_FILTER},
    )
    if len(rows) < 5:
        return {"status": "not enough stories", "count": len(rows)}
    payload = await ex.brief_text([r["payload"] for r in rows])
    for it in payload.get("items", []):
        links, seen = [], set()
        for n in it.pop("sources", []) or []:
            if isinstance(n, int) and 1 <= n <= len(rows):
                r = rows[n - 1]
                if r.get("url") and r["url"] not in seen:
                    seen.add(r["url"])
                    links.append({"source": r.get("source") or "Source", "url": r["url"]})
        it["links"] = links[:3]
    await store.upsert(
        "explainers",
        {"key": key, "kind": "brief", "title": payload.get("headline", "Daily brief"), "published_at": now.isoformat(), "payload": payload},
        on_conflict="key",
    )
    return {"status": "created", "key": key, "stories_used": len(rows)}


def _slots(now: datetime) -> list[datetime]:
    out = []
    for tz in REFRESH_ZONES:
        local = now.astimezone(tz).date()
        for d in (local + timedelta(days=n) for n in (-1, 0, 1)):
            out += [datetime(d.year, d.month, d.day, h, m, tzinfo=tz) for h, m in REFRESH_TIMES]
    return sorted(out)


def last_slot(now: datetime) -> datetime:
    return max(t for t in _slots(now) if t <= now)


def next_slot(now: datetime) -> datetime:
    return min(t for t in _slots(now) if t > now)


async def slot_done(now: datetime) -> bool:
    """A story stored since the latest scheduled time means that refresh already ran, so a restart skips it."""
    since = last_slot(now).astimezone(timezone.utc).isoformat()
    return bool(await store.select("explainers", {"kind": "in.(feed,skip)", "created_at": f"gte.{since}", "select": "key", "limit": "1"}))


async def auto_loop():
    """Refreshes at REFRESH_TIMES without any external scheduler, then builds the daily brief.
    On start it catches up on a missed refresh only, so restarting costs nothing."""
    await asyncio.sleep(5)
    while True:
        try:
            if not await slot_done(datetime.now(timezone.utc)):
                print("[auto] refresh:", await run_refresh(), flush=True)
            if datetime.now(timezone.utc).hour >= BRIEF_HOUR_UTC:
                print("[auto] briefing:", bool(await get_or_make_briefing(None, None, {})))
        except Exception as e:  # never let the loop die
            print("[auto] error:", repr(e))
        now = datetime.now(timezone.utc)
        await asyncio.sleep(max(60, (next_slot(now) - now).total_seconds()))


def _check_secret(x_cron_secret: str | None):
    if not CRON_SECRET or x_cron_secret != CRON_SECRET:
        raise HTTPException(401, "Bad secret")


@app.post("/refresh")
async def refresh(max_new: int | None = None, x_cron_secret: str | None = Header(default=None)):
    _check_secret(x_cron_secret)
    return await run_refresh(max_new)


@app.post("/brief/generate")
async def brief_generate(force: bool = False, x_cron_secret: str | None = Header(default=None)):
    _check_secret(x_cron_secret)
    return await make_brief(force)


# ── Briefing: one per reader per day, a short story round one idea ───────────
_briefing_busy: set[str] = set()  # shortcut: in memory, so two replicas could write the same briefing twice; fine on one


async def get_or_make_briefing(uid: str | None, profile: dict | None, counts: dict[str, int]) -> dict | None:
    now = datetime.now(timezone.utc)
    key = f"briefing-{now.date().isoformat()}-{uid or 'general'}"
    hit = await store.select("explainers", {"key": f"eq.{key}", "limit": "1"})
    if hit:
        return hit[0]
    if key in _briefing_busy:
        raise HTTPException(409, "Your briefing is being written. Try again in a few seconds.")
    since = (now - timedelta(hours=36)).isoformat()
    rows = await store.select(
        "explainers",
        {"kind": "eq.feed", "published_at": f"gte.{since}", "order": "published_at.desc", "limit": "40", **LESSON_FILTER},
    )
    if len(rows) < 5:
        return None
    _briefing_busy.add(key)
    try:
        payload = await ex.briefing_text([r["payload"] for r in rows], profile, counts)
    finally:
        _briefing_busy.discard(key)
    items = []
    for it in payload.get("items", []):
        n = it.pop("story", None)
        if isinstance(n, int) and 1 <= n <= len(rows) and all(i["id"] != rows[n - 1]["key"] for i in items):
            items.append({**it, "id": rows[n - 1]["key"]})
    payload["items"] = items
    return await store.upsert(
        "explainers",
        {"key": key, "kind": "brief", "title": payload.get("headline", "Your briefing"), "published_at": now.isoformat(), "payload": payload, "user_id": uid},
        on_conflict="key",
    )


@app.get("/briefing")
async def briefing(user=Depends(optional_user)):
    uid = user.get("sub") if user else None
    profile, counts = None, {}
    if uid:
        prof = await store.select("profiles", {"user_id": f"eq.{uid}", "limit": "1"})
        profile = prof[0]["data"] if prof else None
        counts = await interest_counts(uid)
    personal = bool(uid and (profile or counts))
    try:
        row = await get_or_make_briefing(uid if personal else None, profile, counts)
    except ex.OverBudget:
        if not personal:
            raise HTTPException(503, OVER_BUDGET)
        personal = False  # out of budget for new writing today: fall back to the general briefing if it exists
        hit = await store.select("explainers", {"key": f"eq.briefing-{datetime.now(timezone.utc).date().isoformat()}-general", "limit": "1"})
        row = hit[0] if hit else None
    except HTTPException:
        raise
    except Exception as e:
        print("[claude error]", repr(e), flush=True)
        raise HTTPException(502, "Could not write your briefing just now. Try again.")
    if not row:
        return {"briefing": None, "personal": personal, "stories": []}
    ids = [it["id"] for it in row["payload"].get("items", [])]
    found = await store.select("explainers", {"key": f"in.({','.join(ids)})"}) if ids else []
    by_key = {r["key"]: r for r in found}
    return {"briefing": shape(row), "personal": personal, "stories": [shape(by_key[k]) for k in ids if k in by_key]}


@app.get("/ideas")
async def ideas():
    return {"ideas": ex.IDEAS}


@app.get("/brief")
async def latest_brief(user=Depends(optional_user)):
    rows = await store.select("explainers", {"kind": "eq.brief", "user_id": "is.null", "order": "published_at.desc", "limit": "1"})
    return {"brief": shape(rows[0]) if rows else None}
