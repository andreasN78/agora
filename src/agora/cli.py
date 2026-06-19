"""Agora command-line interface.

Phase 1 ships ``agora snapshot <TICKER>`` — a market-data view that runs with
no API key. The ``research`` command (full multi-agent brief) arrives in a later
phase.
"""

from __future__ import annotations

import argparse
import sys

from rich.console import Console
from rich.panel import Panel
from rich.table import Table

from . import __version__
from .providers import market_data as md

console = Console()

_DISCLAIMER = "Educational / research demonstration only - NOT investment advice."


def _fmt(value: float | None, *, money: bool = False, pct: bool = False) -> str:
    if value is None:
        return "n/a"
    if pct:
        return f"{value:+.2f}%"
    if money and abs(value) >= 1_000_000:
        for unit, size in (("T", 1e12), ("B", 1e9), ("M", 1e6)):
            if abs(value) >= size:
                return f"{value / size:.2f}{unit}"
    return f"{value:,.2f}"


def _snapshot(symbol: str) -> int:
    try:
        snap = md.get_snapshot(symbol)
    except md.MarketDataError as exc:
        console.print(f"[bold red]Error:[/bold red] {exc}")
        return 1

    quote, profile, fund = snap.quote, snap.profile, snap.fundamentals
    heading = profile.name or quote.symbol
    sub = " | ".join(filter(None, [profile.sector, profile.industry, profile.country]))

    table = Table(show_header=False, box=None, pad_edge=False)
    table.add_column(style="cyan", no_wrap=True)
    table.add_column(style="white")

    change_color = "green" if (quote.change or 0) >= 0 else "red"
    price_line = f"{_fmt(quote.price)} {quote.currency or ''}".strip()
    change_line = f"[{change_color}]{_fmt(quote.change)} ({_fmt(quote.change_percent, pct=True)})[/{change_color}]"

    table.add_row("Price", f"{price_line}   {change_line}")
    table.add_row("Day range", f"{_fmt(quote.day_low)} - {_fmt(quote.day_high)}")
    table.add_row("52-week range", f"{_fmt(quote.year_low)} - {_fmt(quote.year_high)}")
    table.add_row("Market cap", _fmt(quote.market_cap, money=True))
    table.add_row("P/E (trailing)", _fmt(fund.trailing_pe))
    table.add_row("EPS", _fmt(fund.eps))
    table.add_row("Revenue", _fmt(fund.revenue, money=True))
    table.add_row("Profit margin", _fmt((fund.profit_margin or 0) * 100, pct=True) if fund.profit_margin is not None else "n/a")
    table.add_row("Beta", _fmt(fund.beta))
    if profile.website:
        table.add_row("Website", profile.website)

    console.print(Panel(table, title=f"[bold]{heading}[/bold]  ({quote.symbol})", subtitle=sub or None, expand=False))
    if profile.summary:
        console.print(Panel(profile.summary, title="About", expand=False))
    console.print(f"[dim italic]{_DISCLAIMER}[/dim italic]")
    return 0


def _research(symbol: str) -> int:
    from .orchestrator import research  # lazy import — pulls in anthropic

    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

    try:
        with console.status(f"[cyan]Agora is researching {symbol.upper()} ...", spinner="dots"):
            result = research(symbol)
    except Exception as exc:  # noqa: BLE001 - surface any failure cleanly to the user
        console.print(f"[bold red]Error:[/bold red] {exc}")
        return 1

    from rich.markdown import Markdown

    console.print(Markdown(result.brief))
    console.print(
        f"\n[dim]model: {result.model}  |  tokens: {result.input_tokens:,} in / "
        f"{result.output_tokens:,} out  |  est. cost: ${result.est_cost_usd:.4f}[/dim]"
    )
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="agora",
        description="Agora — agentic fintech research analyst. " + _DISCLAIMER,
    )
    parser.add_argument("--version", action="version", version=f"agora {__version__}")
    sub = parser.add_subparsers(dest="command", required=True)

    snap = sub.add_parser("snapshot", help="Print a market-data snapshot for a ticker")
    snap.add_argument("symbol", help="Ticker symbol, e.g. AAPL, MSFT, BTC-USD")

    res = sub.add_parser(
        "research", help="Generate an AI research brief for a ticker (needs ANTHROPIC_API_KEY)"
    )
    res.add_argument("symbol", help="Ticker symbol, e.g. AAPL, MSFT, BTC-USD")

    args = parser.parse_args(argv)
    if args.command == "snapshot":
        return _snapshot(args.symbol)
    if args.command == "research":
        return _research(args.symbol)
    parser.print_help()
    return 2


if __name__ == "__main__":
    sys.exit(main())
