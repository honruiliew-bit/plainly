import feeds


def test_page_text_skips_banners_outside_the_main_content():
    html = (
        "<header><p>An official website of the United States Government. Here is how you know it is real.</p></header>"
        "<main><p>The Federal Reserve Board on Wednesday announced it would hold the federal funds rate at 4.25 percent.</p></main>"
    )

    assert feeds.page_text(html) == "The Federal Reserve Board on Wednesday announced it would hold the federal funds rate at 4.25 percent."


def test_guardian_results_become_stories_with_full_text():
    reply = {"response": {"results": [{
        "webTitle": "Bank of Japan raises rates",
        "webUrl": "https://www.theguardian.com/business/2026/dec/15/boj",
        "webPublicationDate": "2026-12-15T08:00:00Z",
        "fields": {"trailText": "<strong>First</strong> rise in months", "bodyText": "The Bank of Japan raised rates today."},
    }]}}

    [story] = feeds.guardian_items(reply)

    assert story == {
        "source": "The Guardian",
        "url": "https://www.theguardian.com/business/2026/dec/15/boj",
        "title": "Bank of Japan raises rates",
        "summary": "First rise in months",
        "text": "The Bank of Japan raised rates today.",
        "published_at": "2026-12-15T08:00:00+00:00",
    }


def test_an_rss1_feed_becomes_stories():
    xml = """<?xml version="1.0"?><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns="http://purl.org/rss/1.0/" xmlns:dc="http://purl.org/dc/elements/1.1/">
    <item rdf:about="https://x.example/a"><title>Yen slides</title><link>https://x.example/a</link>
    <description>Short text</description><dc:date>2026-12-16T08:00:00Z</dc:date></item></rdf:RDF>"""
    [item] = feeds._parse(xml, "DW")
    assert (item["title"], item["url"], item["summary"]) == ("Yen slides", "https://x.example/a", "Short text")
    assert item["published_at"].startswith("2026-12-16T08:00")


def test_search_apis_become_stories():
    g = feeds.gnews_items({"articles": [{"title": "Rents rise", "url": "https://a.example/1", "description": "d", "content": "c",
                                         "publishedAt": "2026-12-16T02:15:00Z", "source": {"name": "Reuters"}}]})
    n = feeds.newsdata_items({"results": [{"title": "HSBC hit", "link": "https://b.example/2", "description": None,
                                           "pubDate": "2026-12-16 05:27:55", "source_name": "Finimize"}]})
    f = feeds.finnhub_items([{"headline": "United hires", "url": "https://c.example/3", "summary": "s", "datetime": 1797440401, "source": "CNBC"}])
    assert [(i["source"], i["title"]) for i in g + n + f] == [("Reuters", "Rents rise"), ("Finimize", "HSBC hit"), ("CNBC", "United hires")]
    assert g[0]["published_at"].startswith("2026-12-16T02:15") and n[0]["published_at"].startswith("2026-12-16T05:27")
    assert n[0]["summary"] == ""


def test_a_search_api_waits_its_gap_between_calls(monkeypatch):
    import asyncio
    monkeypatch.setenv("TEST_API_KEY", "k")
    feeds._last["TEST_API_KEY"] = feeds.time.monotonic()  # just called
    assert asyncio.run(feeds._fetch_search("TEST_API_KEY", "k", feeds.gnews_items, 20, [("https://x.example", {})])) == []


def test_figures_skip_missing_values():
    import figures
    obs = [{"date": "2026-12-11", "value": "."}, {"date": "2026-12-04", "value": "6.214"}]
    assert figures.line("Average 30-year mortgage rate", "{:.2f}%", obs) == "- Average 30-year mortgage rate: 6.21% (as of 2026-12-04)"


def test_refresh_checks_known_stories_in_small_batches(api, db, monkeypatch):
    """Hundreds of stories in one key list made the database URL too long, so refresh failed."""
    import asyncio, main
    items = [{"source": "X", "url": f"https://x.example/{n}", "title": f"T{n}", "summary": "", "published_at": None} for n in range(250)]
    db.tables["explainers"] = [{"key": feeds.key_for(f"{main.V}|{i['url']}"), "kind": "skip", "payload": {}} for i in items]
    sizes, real = [], db.select

    async def spy(table, params):
        if str(params.get("key", "")).startswith("in."):
            sizes.append(params["key"].count(",") + 1)
        return await real(table, params)

    monkeypatch.setattr(main.store, "select", spy)
    monkeypatch.setattr(main.feeds, "fetch_all", lambda: asyncio.sleep(0, items))
    assert asyncio.run(main.run_refresh())["added"] == 0
    assert sizes and max(sizes) <= 100
