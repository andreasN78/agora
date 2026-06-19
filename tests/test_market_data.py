"""Offline unit tests for market-data helpers (no network)."""

from __future__ import annotations

from agora.providers.market_data import _nan_to_none, compute_change


def test_compute_change_basic():
    change, pct = compute_change(110.0, 100.0)
    assert change == 10.0
    assert round(pct, 2) == 10.0


def test_compute_change_negative():
    change, pct = compute_change(90.0, 100.0)
    assert change == -10.0
    assert round(pct, 2) == -10.0


def test_compute_change_handles_missing_or_zero():
    assert compute_change(None, 100.0) == (None, None)
    assert compute_change(100.0, None) == (None, None)
    assert compute_change(100.0, 0) == (None, None)


def test_nan_to_none():
    assert _nan_to_none(float("nan")) is None
    assert _nan_to_none(3.14) == 3.14
    assert _nan_to_none("x") == "x"
    assert _nan_to_none(None) is None
