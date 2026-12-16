import explain as ex
from conftest import token_for


def test_new_explainer_is_still_saved_after_reload(api):
    made = api.post("/explain", json={"text": "Fed holds rates steady"}, headers=token_for("u1")).json()

    saved = api.get("/saved", headers=token_for("u1")).json()["items"]

    assert [i["id"] for i in saved] == [made["id"]]


def _seed_today(db, n=6):
    from conftest import feed_row
    from datetime import datetime, timezone
    now = datetime.now(timezone.utc).isoformat()
    for i in range(n):
        db.tables["explainers"].append({**feed_row(f"s{i}"), "published_at": now})


def test_each_reader_gets_their_own_briefing_written_once_a_day(api, db, claude):
    _seed_today(db)
    api.post("/profile", json={"housing": "rent", "debts": ["student"], "savings": "small", "work": "employed"}, headers=token_for("u1"))

    first = api.get("/briefing", headers=token_for("u1")).json()
    again = api.get("/briefing", headers=token_for("u1")).json()
    other = api.get("/briefing", headers=token_for("u2")).json()

    assert first["personal"] is True
    assert [s["id"] for s in first["stories"]] == ["s2", "s0"]  # the model's order, mapped to real stories
    assert again["briefing"]["id"] == first["briefing"]["id"]  # cached, not rewritten
    assert other["personal"] is False  # no profile or saves yet: the general briefing
    assert claude.calls == 2  # one for u1, one general


def test_guests_get_the_general_briefing(api, db):
    _seed_today(db)

    body = api.get("/briefing").json()

    assert body["personal"] is False
    assert body["briefing"]["explanation"]["headline"]


def test_a_garbled_briefing_is_not_kept(api, db, claude):
    _seed_today(db)
    from conftest import CANNED
    CANNED["briefing"] = {**CANNED["briefing"], "idea_name": '\n<parameter name="name">Real wages'}
    try:
        assert api.get("/briefing").status_code == 502
        assert not [r for r in db.tables["explainers"] if r["key"].startswith("briefing-")]
    finally:
        CANNED["briefing"] = {**CANNED["briefing"], "idea_name": "Real wages"}


def test_ideas_are_served_for_anyone(api):
    ideas = api.get("/ideas").json()["ideas"]

    assert len(ideas) == 40
    assert {"name", "group", "definition", "how", "example", "q", "options", "answer", "why", "related"} <= set(ideas[0])


def test_a_card_only_names_an_idea_from_the_list(api, claude):
    import asyncio
    from conftest import CANNED
    CANNED["card"] = {**CANNED["card"], "concept": "Made-up idea", "region": "europe"}
    try:
        card = asyncio.run(ex.card_text("Headline", "Body"))
    finally:
        CANNED["card"] = {**CANNED["card"], "concept": "Interest rates", "region": "americas"}

    assert card["concept"] is None
    assert card["region"] == "europe"


def test_a_story_with_no_money_link_keeps_its_plain_headline(api, claude):
    import asyncio
    from conftest import CANNED
    before = CANNED["card"]
    CANNED["card"] = {**before, "money_topic": "made-up", "money_headline": "Your rent could soar", "plain_headline": "Election held"}
    try:
        card = asyncio.run(ex.card_text("Headline", "Body"))
    finally:
        CANNED["card"] = before

    assert card["money_topic"] == "none"
    assert card["money_headline"] == "Election held"


def test_every_reader_prompt_forbids_advice():
    import explain as ex
    for name in ["SYSTEM", "ASK_SYSTEM", "CARD_SYSTEM", "BRIEF_SYSTEM", "BRIEFING_SYSTEM", "PERSONAL_SYSTEM"]:
        assert getattr(ex, name).endswith(ex.NO_ADVICE), name
