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
