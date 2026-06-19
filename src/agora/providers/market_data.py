"""Market-data provider backed by Yahoo Finance (``yfinance``).

Pure, typed functions that the Market-Data MCP server and the agents wrap.
No API key required.
"""

from __future__ import annotations

import logging
import math
from typing import Any, Callable, TypeVar

from ..schemas import (
    CompanyProfile,
    Fundamentals,
    PriceHistory,
    PricePoint,
    Quote,
    Snapshot,
)

logger = logging.getLogger(__name__)

T = TypeVar("T")


class MarketDataError(RuntimeError):
    """Raised when market data cannot be retrieved for a symbol."""


def _ticker(symbol: str) -> Any:
    # Imported lazily so the package imports cheaply and yfinance is only
    # required when market data is actually requested.
    import yfinance as yf

    return yf.Ticker(symbol)


def _nan_to_none(value: Any) -> Any:
    """Normalize float NaN (common in yfinance fields) to ``None``."""
    if isinstance(value, float) and math.isnan(value):
        return None
    return value


def _safe(fn: Callable[[], T]) -> T | None:
    """Return ``fn()`` or ``None`` if it raises / is missing / is NaN."""
    try:
        value = fn()
    except Exception:  # noqa: BLE001 - yfinance raises a wide variety of errors
        return None
    return _nan_to_none(value)


def _safe_info(ticker: Any) -> dict[str, Any]:
    """Yahoo's ``.info`` is slow and occasionally errors; degrade gracefully."""
    info = _safe(lambda: ticker.info)
    return info if isinstance(info, dict) else {}


def compute_change(price: float | None, previous_close: float | None) -> tuple[float | None, float | None]:
    """Return ``(absolute_change, percent_change)`` or ``(None, None)`` if undefined."""
    if price is None or not previous_close:
        return (None, None)
    change = price - previous_close
    return (change, (change / previous_close) * 100.0)


def _quote_from(symbol: str, fast_info: Any) -> Quote:
    price = _safe(lambda: fast_info.last_price)
    previous_close = _safe(lambda: fast_info.previous_close)
    change, change_percent = compute_change(price, previous_close)
    return Quote(
        symbol=symbol,
        price=price,
        currency=_safe(lambda: fast_info.currency),
        previous_close=previous_close,
        change=change,
        change_percent=change_percent,
        day_high=_safe(lambda: fast_info.day_high),
        day_low=_safe(lambda: fast_info.day_low),
        year_high=_safe(lambda: fast_info.year_high),
        year_low=_safe(lambda: fast_info.year_low),
        market_cap=_safe(lambda: fast_info.market_cap),
    )


def _profile_from(symbol: str, info: dict[str, Any]) -> CompanyProfile:
    return CompanyProfile(
        symbol=symbol,
        name=info.get("longName") or info.get("shortName"),
        sector=info.get("sector"),
        industry=info.get("industry"),
        country=info.get("country"),
        website=info.get("website"),
        summary=info.get("longBusinessSummary"),
    )


def _fundamentals_from(symbol: str, info: dict[str, Any]) -> Fundamentals:
    return Fundamentals(
        symbol=symbol,
        trailing_pe=_nan_to_none(info.get("trailingPE")),
        forward_pe=_nan_to_none(info.get("forwardPE")),
        eps=_nan_to_none(info.get("trailingEps")),
        revenue=_nan_to_none(info.get("totalRevenue")),
        profit_margin=_nan_to_none(info.get("profitMargins")),
        gross_margin=_nan_to_none(info.get("grossMargins")),
        dividend_yield=_nan_to_none(info.get("dividendYield")),
        beta=_nan_to_none(info.get("beta")),
    )


def get_quote(symbol: str) -> Quote:
    """Return the latest price quote for ``symbol``."""
    symbol = symbol.upper().strip()
    ticker = _ticker(symbol)
    fast_info = _safe(lambda: ticker.fast_info)
    if fast_info is None:
        raise MarketDataError(f"No market data available for {symbol!r}.")
    quote = _quote_from(symbol, fast_info)
    if quote.price is None:
        raise MarketDataError(f"No price available for {symbol!r} (is the symbol valid?).")
    return quote


def get_company_profile(symbol: str) -> CompanyProfile:
    """Return descriptive company / asset information for ``symbol``."""
    symbol = symbol.upper().strip()
    return _profile_from(symbol, _safe_info(_ticker(symbol)))


def get_fundamentals(symbol: str) -> Fundamentals:
    """Return key valuation / profitability metrics for ``symbol``."""
    symbol = symbol.upper().strip()
    return _fundamentals_from(symbol, _safe_info(_ticker(symbol)))


def get_price_history(symbol: str, period: str = "6mo", interval: str = "1d") -> PriceHistory:
    """Return historical closing prices for ``symbol``.

    ``period`` examples: ``1mo``, ``3mo``, ``6mo``, ``1y``, ``5y``, ``max``.
    """
    symbol = symbol.upper().strip()
    ticker = _ticker(symbol)
    frame = _safe(lambda: ticker.history(period=period, interval=interval))
    points: list[PricePoint] = []
    if frame is not None and not frame.empty and "Close" in frame:
        for index, close in frame["Close"].items():
            value = float(close)
            if math.isnan(value):  # skip incomplete/partial sessions
                continue
            points.append(PricePoint(date=index.date(), close=round(value, 4)))
    return PriceHistory(symbol=symbol, period=period, points=points)


def get_snapshot(symbol: str) -> Snapshot:
    """Return a bundled quote + profile + fundamentals view (one ``.info`` fetch)."""
    symbol = symbol.upper().strip()
    ticker = _ticker(symbol)
    fast_info = _safe(lambda: ticker.fast_info)
    if fast_info is None:
        raise MarketDataError(f"No market data available for {symbol!r}.")
    info = _safe_info(ticker)
    quote = _quote_from(symbol, fast_info)
    if quote.price is None:
        raise MarketDataError(f"No price available for {symbol!r} (is the symbol valid?).")
    return Snapshot(
        quote=quote,
        profile=_profile_from(symbol, info),
        fundamentals=_fundamentals_from(symbol, info),
    )
