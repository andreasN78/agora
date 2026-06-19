"""Market-Data MCP server.

Exposes Agora's market-data provider as Model Context Protocol tools so any
MCP-compatible client (including Agora's own agents) can fetch quotes,
fundamentals, and price history.

Run directly::

    python -m agora.mcp_servers.market_data_server
"""

from __future__ import annotations

from mcp.server.fastmcp import FastMCP

from ..providers import market_data as md

mcp = FastMCP("agora-market-data")


@mcp.tool()
def get_quote(symbol: str) -> dict:
    """Get the latest price quote for a stock/crypto ticker (e.g. AAPL, MSFT, BTC-USD)."""
    return md.get_quote(symbol).model_dump()


@mcp.tool()
def get_fundamentals(symbol: str) -> dict:
    """Get key valuation and profitability metrics (P/E, EPS, revenue, margins, beta)."""
    return md.get_fundamentals(symbol).model_dump()


@mcp.tool()
def get_company_profile(symbol: str) -> dict:
    """Get descriptive company information (name, sector, industry, country, summary)."""
    return md.get_company_profile(symbol).model_dump()


@mcp.tool()
def get_price_history(symbol: str, period: str = "6mo") -> dict:
    """Get historical closing prices. period: 1mo, 3mo, 6mo, 1y, 5y, max."""
    return md.get_price_history(symbol, period=period).model_dump(mode="json")


@mcp.tool()
def get_snapshot(symbol: str) -> dict:
    """Get a bundled snapshot: quote + company profile + fundamentals in one call."""
    return md.get_snapshot(symbol).model_dump()


@mcp.tool()
def get_recent_news(symbol: str, limit: int = 8) -> dict:
    """Get recent news headlines for a ticker with per-headline and overall sentiment (VADER)."""
    from ..providers import news as nd

    return nd.get_recent_news(symbol, limit=limit).model_dump(mode="json")


def main() -> None:
    mcp.run()


if __name__ == "__main__":
    main()
