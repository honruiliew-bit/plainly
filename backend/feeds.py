"""RSS pulls and safe URL text extraction."""
import asyncio
import hashlib
import ipaddress
import os
import re
import socket
import time
from datetime import datetime, timezone
from html import unescape
from urllib.parse import urlparse

import httpx
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime

FEEDS = [
    ("CNBC", "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=10000664"),
    ("CNBC Economy", "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=20910258"),
    ("CNBC Investing", "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=15839069"),
    ("CNBC Top News", "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100003114"),
    ("MarketWatch", "http://feeds.marketwatch.com/marketwatch/topstories/"),
    ("MarketWatch Pulse", "http://feeds.marketwatch.com/marketwatch/marketpulse/"),
    ("Federal Reserve", "https://www.federalreserve.gov/feeds/press_all.xml"),
    ("NYT Business", "https://rss.nytimes.com/services/xml/rss/nyt/Business.xml"),
    ("NYT Economy", "https://rss.nytimes.com/services/xml/rss/nyt/Economy.xml"),
    ("BBC Business", "http://feeds.bbci.co.uk/news/business/rss.xml"),
    ("NPR Economy", "https://feeds.npr.org/1017/rss.xml"),
    ("ECB", "https://www.ecb.europa.eu/rss/press.html"),
    ("Bank of England", "https://www.bankofengland.co.uk/rss/news"),
    # Asia and the wider world
    ("CNA Business", "https://www.channelnewsasia.com/api/v1/rss-outbound-feed?_format=xml&category=6936"),
    ("CNA Asia", "https://www.channelnewsasia.com/api/v1/rss-outbound-feed?_format=xml&category=6511"),
    ("SCMP Business", "https://www.scmp.com/rss/92/feed"),
    ("SCMP Economy", "https://www.scmp.com/rss/12/feed"),
    ("Japan Times", "https://www.japantimes.co.jp/business/feed/"),
    ("ABC Australia", "https://www.abc.net.au/news/feed/51892/rss.xml"),
    ("Al Jazeera", "https://www.aljazeera.com/xml/rss/all.xml"),
    ("France 24", "https://www.france24.com/en/business/rss"),
    # US everyday money: housing, prices, debt and savings, jobs and pay
    ("CNBC Personal Finance", "https://www.cnbc.com/id/21324812/device/rss/rss.html"),
    ("CNBC Real Estate", "https://www.cnbc.com/id/10000115/device/rss/rss.html"),
    ("NYT Your Money", "https://rss.nytimes.com/services/xml/rss/nyt/YourMoney.xml"),
    ("NYT Real Estate", "https://rss.nytimes.com/services/xml/rss/nyt/RealEstate.xml"),
    ("Washington Post Business", "https://feeds.washingtonpost.com/rss/business"),
    ("CBS MoneyWatch", "https://www.cbsnews.com/latest/rss/moneywatch"),
    ("Fox Business Personal Finance", "https://moxie.foxbusiness.com/google-publisher/personal-finance.xml"),
    ("Fox Business Real Estate", "https://moxie.foxbusiness.com/google-publisher/real-estate.xml"),
    ("Kiplinger", "https://www.kiplinger.com/feeds/all"),
    ("NerdWallet", "https://www.nerdwallet.com/blog/feed/"),
    ("CFPB", "https://www.consumerfinance.gov/about-us/newsroom/feed/"),
    ("HousingWire", "https://www.housingwire.com/feed/"),
    ("Mortgage News Daily", "https://www.mortgagenewsdaily.com/rss/full"),
    ("Calculated Risk", "https://www.calculatedriskblog.com/feeds/posts/default"),
    ("EIA", "https://www.eia.gov/rss/todayinenergy.xml"),
    ("US Census", "https://www.census.gov/economic-indicators/indicator.xml"),
    ("Axios", "https://api.axios.com/feed/"),
    # World: policy, trade, conflict
    ("BBC World", "https://feeds.bbci.co.uk/news/world/rss.xml"),
    ("NYT World", "https://rss.nytimes.com/services/xml/rss/nyt/World.xml"),
    ("NPR World", "https://feeds.npr.org/1004/rss.xml"),
    ("Sky News World", "https://feeds.skynews.com/feeds/rss/world.xml"),
    ("Foreign Policy", "https://foreignpolicy.com/feed/"),
    ("The Conversation", "https://theconversation.com/us/business/articles.atom"),
    ("Politico", "https://rss.politico.com/economy.xml"),
    ("Rest of World", "https://restofworld.org/feed/latest/"),
    ("WTO", "https://www.wto.org/library/rss/latest_news_e.xml"),
    ("USTR", "https://ustr.gov/rss.xml"),
    # Europe
    ("DW Business", "https://rss.dw.com/rdf/rss-en-bus"),
    ("DW World", "https://rss.dw.com/rdf/rss-en-world"),
    ("Euronews Business", "https://www.euronews.com/rss?level=theme&name=business"),
    ("Euronews", "https://www.euronews.com/rss"),
    ("Politico Europe", "https://www.politico.eu/feed/"),
    ("European Commission", "https://ec.europa.eu/commission/presscorner/api/rss?language=en"),
    ("Irish Times Business", "https://www.irishtimes.com/arc/outboundfeeds/feed-business/?outputType=xml"),
    ("Sky News Business", "https://feeds.skynews.com/feeds/rss/business.xml"),
    ("The Local Germany", "https://www.thelocal.de/feeds/rss.php"),
    ("Le Monde", "https://www.lemonde.fr/en/rss/une.xml"),
    # Asia-Pacific
    ("Nikkei Asia", "https://asia.nikkei.com/rss/feed/nar"),
    ("Straits Times Business", "https://www.straitstimes.com/news/business/rss.xml"),
    ("Straits Times Asia", "https://www.straitstimes.com/news/asia/rss.xml"),
    ("Business Times", "https://www.businesstimes.com.sg/rss/top-stories"),
    ("The Diplomat", "https://thediplomat.com/feed/"),
    ("Hong Kong Free Press", "https://hongkongfp.com/feed/"),
    ("Bangkok Post Business", "https://www.bangkokpost.com/rss/data/business.xml"),
]
GUARDIAN_RSS = ("The Guardian", "https://www.theguardian.com/uk/business/rss")  # used until a Guardian API key is set
# Official releases are public, so their full text is fetched for the card.
OFFICIAL = {"Federal Reserve", "ECB", "Bank of England", "CFPB", "EIA", "US Census", "USTR"}

TAG = re.compile(r"<[^>]+>")
SCRIPT = re.compile(r"<(script|style|nav|footer|header|aside)[\s\S]*?</\1>", re.I)


def key_for(s: str) -> str:
    return hashlib.sha256(s.strip().lower().encode()).hexdigest()[:32]


def clean(html: str) -> str:
    return re.sub(r"\s+", " ", unescape(TAG.sub(" ", SCRIPT.sub(" ", html)))).strip()


def _text(el, *names):
    for n in names:
        found = el.find(n)
        if found is not None and (found.text or "").strip():
            return found.text
    return ""


def _parse(xml: str, source: str) -> list[dict]:
    root = ET.fromstring(xml)
    atom = "{http://www.w3.org/2005/Atom}"
    rss1, dc = "{http://purl.org/rss/1.0/}", "{http://purl.org/dc/elements/1.1/}"  # RSS 1.0 (RDF), used by DW and Nikkei
    nodes = root.findall(".//item") or root.findall(f".//{atom}entry") or root.findall(f".//{rss1}item")
    out = []
    for e in nodes[:50]:  # refresh keeps only the last day's stories
        title = clean(_text(e, "title", f"{atom}title", f"{rss1}title"))
        link = _text(e, "link", f"{rss1}link")
        if not link:
            a = e.find(f"{atom}link")
            link = a.get("href", "") if a is not None else ""
        summary = clean(_text(e, "description", f"{atom}summary", f"{atom}content", f"{rss1}description"))
        raw = _text(e, "pubDate", f"{atom}updated", f"{atom}published", f"{dc}date")
        published = None
        if raw:
            try:
                published = parsedate_to_datetime(raw).astimezone(timezone.utc).isoformat()
            except Exception:
                try:
                    published = datetime.fromisoformat(raw.replace("Z", "+00:00")).isoformat()
                except Exception:
                    published = None
        if link and title:
            out.append({"source": source, "url": link.strip(), "title": title, "summary": summary, "published_at": published})
    return out


async def _fetch_feed(source: str, url: str) -> list[dict]:
    try:
        async with httpx.AsyncClient(timeout=12, follow_redirects=True, headers={"User-Agent": "Plainly/1.0"}) as c:
            r = await c.get(url)
            r.raise_for_status()
        return _parse(r.text, source)
    except Exception:
        return []


def guardian_items(reply: dict) -> list[dict]:
    out = []
    for r in reply.get("response", {}).get("results", []):
        f = r.get("fields", {})
        out.append({
            "source": "The Guardian",
            "url": r["webUrl"],
            "title": r["webTitle"],
            "summary": clean(f.get("trailText", "")),
            "text": f.get("bodyText", ""),
            "published_at": datetime.fromisoformat(r["webPublicationDate"].replace("Z", "+00:00")).isoformat(),
        })
    return out


async def _fetch_guardian(key: str) -> list[dict]:
    """Full article text from the Guardian's Open Platform, free for non-commercial use."""
    try:
        async with httpx.AsyncClient(timeout=15) as c:
            r = await c.get("https://content.guardianapis.com/search", params={
                "api-key": key, "section": "business|money|world", "order-by": "newest",
                "page-size": "30", "show-fields": "trailText,bodyText",
            })
            r.raise_for_status()
        return guardian_items(r.json())
    except Exception:
        return []


def _iso(s) -> str | None:
    try:
        if isinstance(s, (int, float)) or str(s).isdigit():
            return datetime.fromtimestamp(int(s), timezone.utc).isoformat()
        return datetime.fromisoformat(str(s).replace("Z", "+00:00").replace(" ", "T")).astimezone(timezone.utc).isoformat()
    except Exception:
        return None


def _item(source, url, title, summary, published, text="") -> dict:
    return {"source": source or "News", "url": url, "title": clean(title or ""), "summary": clean(summary or ""), "text": text or "", "published_at": _iso(published)}


def gnews_items(j: dict) -> list[dict]:
    return [_item(a["source"]["name"], a["url"], a["title"], a.get("description"), a.get("publishedAt"), a.get("content")) for a in j.get("articles", [])]


def newsdata_items(j: dict) -> list[dict]:  # newsdata dates are UTC without a zone
    return [_item(a.get("source_name"), a["link"], a["title"], a.get("description"), (a.get("pubDate") or "") + "+00:00") for a in j.get("results") or []]


def marketaux_items(j: dict) -> list[dict]:
    return [_item(a.get("source"), a["url"], a["title"], a.get("description") or a.get("snippet"), a.get("published_at")) for a in j.get("data", [])]


def finnhub_items(j: list) -> list[dict]:
    return [_item(a.get("source"), a["url"], a["headline"], a.get("summary"), a.get("datetime")) for a in j[:20]]


GN = "https://gnews.io/api/v4/"
ND = "https://newsdata.io/api/1/latest"
MA = "https://api.marketaux.com/v1/news/all"
_gn = {"lang": "en", "max": 10}
# (env key, key param, parser, minutes between calls, queries). Every query runs on each call; the gap keeps
# GNews (100 a day), NewsData (200) and Marketaux (100) inside their free limits even if refresh is forced.
SEARCH_APIS = [
    ("GNEWS_API_KEY", "apikey", gnews_items, 240, [
        (GN + "top-headlines", {**_gn, "category": "business", "country": "us"}),
        (GN + "search", {**_gn, "country": "us", "q": '"mortgage rates" OR "rent prices" OR "home prices" OR "housing market"'}),
        (GN + "search", {**_gn, "country": "us", "q": 'inflation OR "grocery prices" OR "gas prices" OR tariffs'}),
        (GN + "search", {**_gn, "country": "us", "q": '"credit card" OR "student loans" OR "interest rates" OR "savings account"'}),
        (GN + "search", {**_gn, "country": "us", "q": 'layoffs OR hiring OR wages OR "jobs report"'}),
        (GN + "top-headlines", {**_gn, "category": "business", "country": "gb"}),
        (GN + "top-headlines", {**_gn, "category": "business", "country": "sg"}),
        (GN + "top-headlines", {**_gn, "category": "world"}),
    ]),
    ("NEWSDATA_API_KEY", "apikey", newsdata_items, 240, [
        (ND, {"language": "en", "country": "us", "category": "business"}),
        (ND, {"language": "en", "country": "gb,de,fr,ie,nl", "category": "business"}),
        (ND, {"language": "en", "country": "jp,cn,sg,kr,tw", "category": "business"}),
        (ND, {"language": "en", "country": "au,hk,my,id,ph", "category": "business"}),
        (ND, {"language": "en", "country": "us,gb", "category": "politics,world"}),
        (ND, {"language": "en", "country": "us", "q": "mortgage OR rent OR inflation OR layoffs"}),
    ]),
    ("MARKETAUX_API_KEY", "api_token", marketaux_items, 240, [
        (MA, {"language": "en", "filter_entities": "true", "countries": "us"}),
        (MA, {"language": "en", "filter_entities": "true", "countries": "gb,de,fr"}),
        (MA, {"language": "en", "filter_entities": "true", "countries": "jp,in,sg,hk"}),
    ]),
    ("FINNHUB_API_KEY", "token", finnhub_items, 240, [("https://finnhub.io/api/v1/news", {"category": "general"})]),
]
# shortcut: call times live in memory, so restarts can spend a few extra calls; move to the database if limits bite.
_last: dict[str, float] = {}


async def _fetch_search(env: str, key_param: str, parse, gap_min: int, queries: list) -> list[dict]:
    key = os.getenv(env, "")
    if not key or time.monotonic() - _last.get(env, -1e9) < gap_min * 60:
        return []
    _last[env] = time.monotonic()
    out = []
    async with httpx.AsyncClient(timeout=15) as c:
        for url, params in queries:
            try:  # one failed query keeps the others' stories
                r = await c.get(url, params={**params, key_param: key})
                r.raise_for_status()
                out += [i for i in parse(r.json()) if i["url"] and i["title"]]
            except Exception as e:
                print(f"[feeds] {env.split('_')[0].lower()} failed: {type(e).__name__}", flush=True)
    return out


STOP = {"at", "in", "to", "of", "on", "as", "is", "by", "an", "or", "be", "it", "up", "the", "and", "for", "with", "from", "that", "this", "its", "into", "over", "after", "amid", "says", "said", "new", "will", "could", "may", "are", "has", "have", "was", "were", "but", "not", "you", "your", "what", "why", "how", "who"}
INDIA = re.compile(r"\b(india|indian|indians|modi|rupee|rupees|mumbai|delhi|bengaluru|sensex|nifty|rbi)\b", re.I)


def _words(title: str) -> set[str]:
    return {w.strip(".") for w in re.findall(r"[a-z0-9$%.]+", title.lower()) if w.strip(".") not in STOP and len(w.strip(".")) > 1}


def _same(a: set[str], b: set[str]) -> bool:
    """Half the words in common, or the same figure (not a year) plus another word: '3.6%' twice is one event."""
    if not a or not b:
        return False
    shared = a & b
    figure = any(any(c.isdigit() for c in w) and not re.fullmatch(r"20\d\d", w) for w in shared)
    return len(shared) / len(a | b) >= 0.5 or (figure and len(shared) >= 2)


def dedupe(items: list[dict], seen: list[str] = ()) -> list[dict]:
    """Headlines about one event collapse to the earliest item (RSS before search APIs).
    Titles in seen (already published) knock out their repeats too."""
    known = [_words(t) for t in seen]
    keep = []
    for i in items:
        w = _words(i["title"])
        if not any(_same(w, k) for k in known):
            known.append(w)
            keep.append(i)
    return keep


def about_india(title: str) -> bool:
    return bool(INDIA.search(title))


def cap_per_source(items: list[dict], cap: int) -> list[dict]:
    seen: dict[str, int] = {}
    out = []
    for i in items:
        seen[i["source"]] = seen.get(i["source"], 0) + 1
        if seen[i["source"]] <= cap:
            out.append(i)
    return out


async def fetch_all() -> list[dict]:
    key = os.getenv("GUARDIAN_API_KEY", "")
    jobs = [_fetch_feed(s, u) for s, u in FEEDS] + [_fetch_guardian(key) if key else _fetch_feed(*GUARDIAN_RSS)]
    jobs += [_fetch_search(*a) for a in SEARCH_APIS]
    batches = await asyncio.gather(*jobs)
    seen, items = set(), []
    for b in batches:
        for i in b:
            if i["url"] not in seen:
                seen.add(i["url"])
                items.append(i)
    items.sort(key=lambda i: i["published_at"] or "", reverse=True)
    return items


def _is_public(host: str) -> bool:
    try:
        for info in socket.getaddrinfo(host, None):
            ip = ipaddress.ip_address(info[4][0])
            if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
                return False
        return True
    except Exception:
        return False


def page_text(html: str) -> str:
    """The page's paragraphs, from its <main> or <article> when it has one, so site banners and cookie notices stay out."""
    m = (re.search(r"<main[\s>][\s\S]*</main>", html, re.I) or re.search(r"<article[\s>][\s\S]*</article>", html, re.I)
         or re.search(r"<div[^>]*id=\"article\"[\s\S]*", html, re.I))  # the Fed's pages
    paras = re.findall(r"<p[^>]*>([\s\S]*?)</p>", m.group(0) if m else html, re.I)
    return " ".join(c for c in (clean(x) for x in paras) if len(c) > 40)


async def fetch_article_text(url: str) -> tuple[str, str]:
    """Returns (title, text). Blocks non-http(s) and private network targets."""
    p = urlparse(url)
    if p.scheme not in ("http", "https") or not p.hostname or not _is_public(p.hostname):
        raise ValueError("That link cannot be fetched.")
    async with httpx.AsyncClient(timeout=15, follow_redirects=False, headers={"User-Agent": "Mozilla/5.0 Plainly/1.0"}) as c:
        r = await c.get(url)
        if r.is_redirect:
            loc = r.headers.get("location", "")
            p2 = urlparse(loc)
            if p2.hostname and _is_public(p2.hostname) and p2.scheme in ("http", "https"):
                r = await c.get(loc)
        r.raise_for_status()
    html = r.text[:600_000]
    m = re.search(r"<title[^>]*>([\s\S]*?)</title>", html, re.I)
    title = clean(m.group(1)) if m else ""
    text = page_text(html)
    if len(text) < 200:
        raise ValueError("Could not read enough text from that page. Paste the article text instead.")
    return title, text
