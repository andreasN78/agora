"""Typed domain models shared across providers, agents, and the API."""

from __future__ import annotations

from datetime import date

from pydantic import BaseModel, Field


class Quote(BaseModel):
    """A point-in-time price quote."""

    symbol: str
    price: float | None = None
    currency: str | None = None
    previous_close: float | None = None
    change: float | None = None
    change_percent: float | None = None
    day_high: float | None = None
    day_low: float | None = None
    year_high: float | None = None
    year_low: float | None = None
    market_cap: float | None = None


class CompanyProfile(BaseModel):
    """Descriptive company / asset information."""

    symbol: str
    name: str | None = None
    sector: str | None = None
    industry: str | None = None
    country: str | None = None
    website: str | None = None
    summary: str | None = None


class Fundamentals(BaseModel):
    """Key valuation and profitability metrics."""

    symbol: str
    trailing_pe: float | None = None
    forward_pe: float | None = None
    eps: float | None = None
    revenue: float | None = None
    profit_margin: float | None = None
    gross_margin: float | None = None
    dividend_yield: float | None = None
    beta: float | None = None


class PricePoint(BaseModel):
    """A single historical close."""

    date: date
    close: float


class PriceHistory(BaseModel):
    """A series of historical closes."""

    symbol: str
    period: str
    points: list[PricePoint] = Field(default_factory=list)


class Snapshot(BaseModel):
    """A bundled market-data view used by the CLI and the Market-Data Agent."""

    quote: Quote
    profile: CompanyProfile
    fundamentals: Fundamentals


class NewsItem(BaseModel):
    """A single news headline with VADER sentiment."""

    title: str
    publisher: str | None = None
    url: str | None = None
    published: str | None = None
    sentiment: float | None = None  # VADER compound score in [-1, 1]
    sentiment_label: str | None = None  # Positive / Neutral / Negative


class NewsDigest(BaseModel):
    """Recent headlines for a symbol plus an aggregate sentiment."""

    symbol: str
    items: list[NewsItem] = Field(default_factory=list)
    overall_sentiment: float | None = None
    overall_label: str | None = None
