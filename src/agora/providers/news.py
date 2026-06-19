"""Recent-news provider with VADER sentiment scoring.

Headlines come from Yahoo Finance (via yfinance, no API key). Each headline is
scored with VADER — a classic lexicon-based sentiment analyzer — and an overall
sentiment is aggregated across headlines.
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any

from vaderSentiment.vaderSentiment import SentimentIntensityAnalyzer

from ..schemas import NewsDigest, NewsItem

logger = logging.getLogger(__name__)
_analyzer = SentimentIntensityAnalyzer()


def label_for(compound: float | None) -> str | None:
    """Map a VADER compound score to a label using the standard thresholds."""
    if compound is None:
        return None
    if compound >= 0.05:
        return "Positive"
    if compound <= -0.05:
        return "Negative"
    return "Neutral"


def score_sentiment(text: str | None) -> tuple[float | None, str | None]:
    """Return ``(compound, label)`` for ``text`` (or ``(None, None)`` if empty)."""
    if not text:
        return (None, None)
    compound = _analyzer.polarity_scores(text)["compound"]
    return (compound, label_for(compound))


def _ticker(symbol: str) -> Any:
    import yfinance as yf

    return yf.Ticker(symbol)


def _epoch_to_date(ts: Any) -> str | None:
    try:
        return datetime.fromtimestamp(int(ts), tz=timezone.utc).date().isoformat()
    except Exception:  # noqa: BLE001
        return None


def _parse_raw(raw: dict[str, Any]) -> NewsItem | None:
    """Parse one yfinance news entry (handles both the old flat and new nested shapes)."""
    content = raw.get("content") if isinstance(raw, dict) else None
    if isinstance(content, dict):  # newer yfinance shape
        title = content.get("title")
        publisher = (content.get("provider") or {}).get("displayName")
        url = (content.get("canonicalUrl") or {}).get("url") or (
            content.get("clickThroughUrl") or {}
        ).get("url")
        published = content.get("pubDate")
    else:  # older flat shape
        title = raw.get("title")
        publisher = raw.get("publisher")
        url = raw.get("link")
        published = _epoch_to_date(raw.get("providerPublishTime"))

    if not title:
        return None
    sentiment, sentiment_label = score_sentiment(title)
    return NewsItem(
        title=title,
        publisher=publisher,
        url=url,
        published=str(published) if published else None,
        sentiment=sentiment,
        sentiment_label=sentiment_label,
    )


def get_recent_news(symbol: str, limit: int = 8) -> NewsDigest:
    """Return up to ``limit`` recent headlines for ``symbol`` with sentiment."""
    symbol = symbol.upper().strip()
    try:
        raw_items = _ticker(symbol).news or []
    except Exception:  # noqa: BLE001 - yfinance news is best-effort
        raw_items = []

    items: list[NewsItem] = []
    for raw in raw_items[: max(limit, 0)]:
        try:
            item = _parse_raw(raw)
        except Exception:  # noqa: BLE001
            item = None
        if item is not None:
            items.append(item)

    scored = [item.sentiment for item in items if item.sentiment is not None]
    overall = sum(scored) / len(scored) if scored else None
    return NewsDigest(
        symbol=symbol,
        items=items,
        overall_sentiment=round(overall, 4) if overall is not None else None,
        overall_label=label_for(overall),
    )
