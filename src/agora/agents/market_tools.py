"""In-process market-data tools for the orchestrator.

These wrap the SAME provider (`agora.providers.market_data`) that the market-data
MCP server exposes — one source of truth, two consumption paths:
  * the MCP server, for interoperability with any MCP client, and
  * these `@beta_tool` functions, which the orchestrator calls in-process (robust
    and fast — no subprocess pipe to manage).
"""

from __future__ import annotations

import json

from anthropic import beta_tool

from ..providers import market_data as md


def _dump(model: object) -> str:
    return json.dumps(model.model_dump(), default=str)  # type: ignore[attr-defined]


@beta_tool
def get_snapshot(symbol: str) -> str:
    """Combined snapshot — latest quote, company/asset profile, and key fundamentals.

    The best first call for any ticker. Symbol examples: AAPL, MSFT, BTC-USD.
    """
    try:
        return _dump(md.get_snapshot(symbol))
    except md.MarketDataError as exc:
        return json.dumps({"error": str(exc)})


@beta_tool
def get_quote(symbol: str) -> str:
    """Latest price quote: price, change, day range, 52-week range, market cap."""
    try:
        return _dump(md.get_quote(symbol))
    except md.MarketDataError as exc:
        return json.dumps({"error": str(exc)})


@beta_tool
def get_fundamentals(symbol: str) -> str:
    """Valuation & profitability metrics: P/E, EPS, revenue, margins, dividend yield, beta."""
    return _dump(md.get_fundamentals(symbol))


@beta_tool
def get_company_profile(symbol: str) -> str:
    """Company/asset profile: name, sector, industry, country, website, business summary."""
    return _dump(md.get_company_profile(symbol))


@beta_tool
def get_price_history(symbol: str, period: str = "6mo") -> str:
    """Historical closing prices. period: 1mo, 3mo, 6mo, 1y, 5y, max."""
    return _dump(md.get_price_history(symbol, period=period))


MARKET_TOOLS = [
    get_snapshot,
    get_quote,
    get_fundamentals,
    get_company_profile,
    get_price_history,
]
