import asyncio
from datetime import datetime
from zoneinfo import ZoneInfo

import explain as ex
import main

NY = ZoneInfo("America/New_York")


def test_the_editor_pick_keeps_only_real_story_numbers(claude):
    items = [{"source": "S", "title": f"T{n}", "summary": ""} for n in range(5)]
    picks = asyncio.run(ex.pick_stories(items, 3))
    assert len(picks) == 2 and len(set(picks)) == 2 and all(0 <= k < 5 for k in picks)


def test_refresh_writes_only_the_picked_stories_and_skips_the_rest(api, db, monkeypatch):
    items = [{"source": "S", "url": f"https://x.example/{n}", "title": f"T{n}", "summary": "", "published_at": None} for n in range(5)]
    monkeypatch.setattr(main.feeds, "fetch_all", lambda: asyncio.sleep(0, items))
    out = asyncio.run(main.run_refresh(max_new=2))
    kinds = sorted(r["kind"] for r in db.tables["explainers"])
    assert out["added"] == 2
    assert kinds == ["feed", "feed", "skip", "skip", "skip"]


def test_slots_are_morning_afternoon_and_evening():
    now = datetime(2026, 12, 16, 15, 0, tzinfo=NY)
    assert main.last_slot(now) == datetime(2026, 12, 16, 13, 0, tzinfo=NY)
    assert main.next_slot(now) == datetime(2026, 12, 16, 19, 0, tzinfo=NY)
    early = datetime(2026, 12, 16, 6, 0, tzinfo=NY)
    assert main.last_slot(early) == datetime(2026, 12, 15, 19, 0, tzinfo=NY)


def test_a_restart_does_not_refresh_again_if_this_slot_already_ran(db):
    db.tables["explainers"] = [{"key": "k", "kind": "feed", "payload": {}, "created_at": "2026-12-16T18:30:00+00:00"}]
    assert asyncio.run(main.slot_done(datetime(2026, 12, 16, 15, 0, tzinfo=NY)))  # 13:00 NY is 18:00 UTC
    assert not asyncio.run(main.slot_done(datetime(2026, 12, 16, 20, 0, tzinfo=NY)))


def test_same_event_headlines_merge_and_the_first_source_wins():
    import feeds
    items = [{"source": s, "title": t} for s, t in [
        ("Bloomberg", "UK inflation unexpectedly holds at 3.6% in November"),
        ("Biztoc", "UK inflation unchanged at 3.6% in November"),
        ("Finimize", "UK Inflation Held At 3.6% Just Before A BoE Decision"),
        ("Biztoc", "UK inflation rate remains at 3.6%"),
        ("CNBC", "Home prices could rise 3% in 2027"),
        ("Reuters", "Fed holds rates steady"),
    ]]
    assert [i["source"] for i in feeds.dedupe(items)] == ["Bloomberg", "CNBC", "Reuters"]


def test_india_stories_are_left_out():
    import feeds
    assert feeds.about_india("Modi in Brussels to ink EU trade pact")
    assert feeds.about_india("US and India strike trade deal")
    assert not feeds.about_india("Indiana farmers face higher costs")


def test_no_source_fills_the_page():
    import feeds
    items = [{"source": "EIA", "title": f"Fuel story {n}"} for n in range(9)] + [{"source": "CNBC", "title": "Jobs"}]
    assert [i["source"] for i in feeds.cap_per_source(items, 4)] == ["EIA"] * 4 + ["CNBC"]
