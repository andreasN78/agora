"""Smoke test for the market-data provider — verifies live data flows. No API key needed.

Usage:
    python scripts/smoke_market_data.py [SYMBOL]
"""

from __future__ import annotations

import sys

from agora.providers import market_data as md


def main() -> int:
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    symbol = sys.argv[1] if len(sys.argv) > 1 else "AAPL"
    print(f"Fetching snapshot for {symbol} ...\n")

    try:
        snap = md.get_snapshot(symbol)
    except md.MarketDataError as exc:
        print(f"FAILED: {exc}")
        return 1

    print("Quote:       ", snap.quote.model_dump())
    profile = snap.profile.model_dump()
    summary = (profile.pop("summary") or "")[:140]
    print("Profile:     ", profile)
    print("Summary:     ", summary, "...")
    print("Fundamentals:", snap.fundamentals.model_dump())

    hist = md.get_price_history(symbol, period="1mo")
    last = hist.points[-1].model_dump(mode="json") if hist.points else None
    print(f"\nPrice history: {len(hist.points)} points (last: {last})")

    print("\nOK - market-data provider is working.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
