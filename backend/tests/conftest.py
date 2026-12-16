"""Fakes at the three system edges: Supabase PostgREST (store), Anthropic (explain._client), Supabase JWKS (auth)."""
import os
import sys
import time
from types import SimpleNamespace

os.environ.update(AUTO_REFRESH="0", SUPABASE_URL="https://fake.supabase.co", CRON_SECRET="test-secret")
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

import pytest  # noqa: E402
from cryptography.hazmat.primitives.asymmetric import rsa  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from jose import jwk, jwt  # noqa: E402

import explain as ex  # noqa: E402
import main  # noqa: E402
import store  # noqa: E402

_PRIVATE = rsa.generate_private_key(public_exponent=65537, key_size=2048)
_PEM = _PRIVATE.private_bytes(
    encoding=__import__("cryptography.hazmat.primitives.serialization", fromlist=["x"]).Encoding.PEM,
    format=__import__("cryptography.hazmat.primitives.serialization", fromlist=["x"]).PrivateFormat.PKCS8,
    encryption_algorithm=__import__("cryptography.hazmat.primitives.serialization", fromlist=["x"]).NoEncryption(),
)
_JWK = {**jwk.construct(_PEM, "RS256").public_key().to_dict(), "kid": "test", "alg": "RS256"}


def token_for(user_id: str) -> dict:
    claims = {"sub": user_id, "aud": "authenticated", "role": "authenticated", "exp": int(time.time()) + 3600}
    return {"Authorization": f"Bearer {jwt.encode(claims, _PEM, algorithm='RS256', headers={'kid': 'test'})}"}


class FakeDB:
    """In-memory PostgREST: supports the filters main.py uses (eq., in.(), gte., payload->>field, select aliases, limit)."""

    KEYS = {"explainers": ["key"], "saved_items": ["user_id", "key"], "profiles": ["user_id"], "personal_impacts": ["user_id", "key"]}

    def __init__(self):
        self.tables: dict[str, list[dict]] = {t: [] for t in self.KEYS}

    @staticmethod
    def _get(row, col):
        if "->>" in col:
            c, f = col.split("->>")
            v = (row.get(c) or {}).get(f)
            return None if v is None else str(v)
        return row.get(col)

    def _match(self, row, col, cond):
        v = self._get(row, col)
        op, _, arg = cond.partition(".")
        if op == "eq":
            return v is not None and str(v) == arg
        if op == "in":
            return v in arg.strip("()").split(",")
        if op == "gte":
            return v is not None and str(v) >= arg
        raise NotImplementedError(cond)

    async def select(self, table, params):
        rows = [r for r in self.tables[table] if all(
            self._match(r, k, v) for k, v in params.items() if k not in ("select", "order", "limit"))]
        if "limit" in params:
            rows = rows[: int(params["limit"])]
        if "select" in params:
            out = []
            for r in rows:
                o = {}
                for part in params["select"].split(","):
                    alias, _, col = part.rpartition(":")
                    o[alias or col] = self._get(r, col)
                out.append(o)
            rows = out
        return [dict(r) for r in rows]

    async def upsert(self, table, row, on_conflict):
        cols = on_conflict.split(",")
        rows = self.tables[table]
        for r in rows:
            if all(r.get(c) == row.get(c) for c in cols):
                r.update(row)
                return dict(r)
        rows.append({"created_at": "2026-12-15T00:00:00Z", **row})
        return dict(rows[-1])

    async def delete(self, table, params):
        self.tables[table] = [r for r in self.tables[table] if not all(self._match(r, k, v) for k, v in params.items())]


CANNED = {
    "deep_dive": {
        "is_financial": True, "topic": "rates", "plain_headline": "Borrowing stays pricey", "tldr": "Rates held.",
        "mechanism": "m", "impact": [], "sections": [{"heading": "h", "body": "b", "example": "e"}],
        "takeaways": ["a", "b", "c"], "follow_ups": ["q1", "q2", "q3"], "jargon": [], "unknowns": "u",
    },
    "briefing": {
        "headline": "Your pay stopped keeping up", "body": "Para one.\n\nPara two.",
        "idea_name": "Real wages", "idea_definition": "Pay after prices.", "idea_example": "3% raise, 4% prices.",
        "items": [{"story": 3, "teaches": "Real wages"}, {"story": 1, "teaches": "Tariffs"}, {"story": 99, "teaches": "Bad number"}],
        "words": ["real wages", "tariff"],
    },
    "pick": {"picks": [3, 1, 3, 99, 0]},
    "advice_check": {"has_advice": False, "advice": []},
    "card": {"is_financial": True, "topic": "rates", "plain_headline": "p", "tldr": "t", "mechanism": "m", "concept": "Interest rates", "region": "americas", "importance": 3, "world": False, "impact": []},
}


class FakeClaude:
    """Every call costs $0.60 at Haiku 4.5 prices: 100k input tokens ($0.10) + 100k output ($0.50)."""

    def __init__(self):
        self.calls = 0
        self.messages = self
        self.text = "An answer."
        self.seen: list[dict] = []

    async def create(self, **kw):
        self.calls += 1
        self.seen.append(kw)
        usage = SimpleNamespace(input_tokens=100_000, output_tokens=100_000)
        name = (kw.get("tool_choice") or {}).get("name")
        if name:
            block = SimpleNamespace(type="tool_use", input=dict(CANNED.get(name, {})))
        else:
            block = SimpleNamespace(type="text", text=self.text)
        return SimpleNamespace(usage=usage, content=[block])


@pytest.fixture
def db(monkeypatch):
    fake = FakeDB()
    for name in ("select", "upsert", "delete"):
        monkeypatch.setattr(store, name, getattr(fake, name))
    return fake


@pytest.fixture
def claude(monkeypatch):
    fake = FakeClaude()
    monkeypatch.setattr(ex, "_client", fake)
    monkeypatch.setattr(ex, "DAILY_USD", 5.0)
    monkeypatch.setattr(ex, "_spend", {"day": "", "usd": 0.0})
    return fake


@pytest.fixture
def api(db, claude, monkeypatch):
    monkeypatch.setattr(main, "_jwks_cache", {"keys": [_JWK]})
    monkeypatch.setattr(main, "_hits", __import__("collections").defaultdict(__import__("collections").deque))
    return TestClient(main.app)


def feed_row(key: str, with_deep_dive: bool = False) -> dict:
    payload = {**CANNED["card"], "lesson_v": ex.LESSON_VERSION, "source_text": "Fed holds rates."}
    if with_deep_dive:
        payload.update(CANNED["deep_dive"])
    return {"key": key, "kind": "feed", "title": f"Story {key}", "source": "Wire", "url": f"https://x/{key}",
            "published_at": "2026-12-15T10:00:00Z", "payload": payload}
