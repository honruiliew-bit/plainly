"""Latest US money figures from FRED, so "If you..." notes can quote a real number."""
import asyncio
import os
import time

import httpx

# FRED republishes BLS (prices, pay, jobs), EIA (gas) and Freddie Mac (mortgages), so one key covers them.
SERIES = [
    ("MORTGAGE30US", "lin", "Average 30-year mortgage rate", "{:.2f}%"),
    ("DFEDTARU", "lin", "Federal Reserve rate, top of its range", "{:.2f}%"),
    ("TERMCBCCALLNS", "lin", "Average credit card rate for people paying interest", "{:.2f}%"),
    ("CPIAUCSL", "pc1", "Prices, change over a year", "{:.1f}%"),
    ("CUSR0000SAF11", "pc1", "Grocery prices, change over a year", "{:.1f}%"),
    ("CUSR0000SEHA", "pc1", "Rent, change over a year", "{:.1f}%"),
    ("GASREGW", "lin", "Regular gas, per gallon", "${:.2f}"),
    ("UNRATE", "lin", "Unemployment rate", "{:.1f}%"),
    ("CES0500000003", "pc1", "Average hourly pay, change over a year", "{:.1f}%"),
]
_cache: tuple[float, str] = (0.0, "")


def line(label: str, fmt: str, observations: list[dict]) -> str:
    """The newest real value; FRED marks a missing one with '.'."""
    for o in observations:
        if o.get("value") not in (None, "", "."):
            return f"- {label}: {fmt.format(float(o['value']))} (as of {o['date']})"
    return ""


async def _one(c: httpx.AsyncClient, key: str, sid: str, units: str, label: str, fmt: str) -> str:
    try:
        r = await c.get("https://api.stlouisfed.org/fred/series/observations", params={
            "series_id": sid, "units": units, "api_key": key, "file_type": "json", "sort_order": "desc", "limit": 5})
        r.raise_for_status()
        return line(label, fmt, r.json().get("observations", []))
    except Exception:
        return ""


async def latest() -> str:
    """All figures as text lines, refreshed every 6 hours. Empty without FRED_API_KEY."""
    global _cache
    key = os.getenv("FRED_API_KEY", "")
    if not key or time.monotonic() - _cache[0] < 6 * 3600:
        return _cache[1]
    async with httpx.AsyncClient(timeout=15) as c:
        lines = await asyncio.gather(*[_one(c, key, *s) for s in SERIES])
    text = "\n".join(l for l in lines if l)
    if text:
        _cache = (time.monotonic(), text)
    return text
