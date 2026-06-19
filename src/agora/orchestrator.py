"""The Agora orchestrator (lead analyst).

Gives the market-data + news tools to Claude via the SDK tool runner and asks the
model to produce a structured research brief. Runs synchronously and in-process
for robustness (the MCP server remains available as a standalone artifact).

`research_events` yields a live event stream (status / tool calls / final brief)
for the streaming API; `research` is a convenience wrapper returning the result.
"""

from __future__ import annotations

from collections.abc import Iterator
from dataclasses import dataclass
from typing import Any

import anthropic

from .agents.market_tools import MARKET_TOOLS
from .agents.news_tools import NEWS_TOOLS
from .agents.prompts import ORCHESTRATOR_SYSTEM
from .config import get_settings

# Rough cost estimate using Claude Opus 4.8 list pricing ($ per 1M tokens).
_PRICE_IN_PER_M = 5.0
_PRICE_OUT_PER_M = 25.0

_TOOLS = MARKET_TOOLS + NEWS_TOOLS


@dataclass
class ResearchResult:
    """The output of a research run plus lightweight usage telemetry."""

    symbol: str
    brief: str
    model: str
    input_tokens: int = 0
    output_tokens: int = 0

    @property
    def est_cost_usd(self) -> float:
        return (
            self.input_tokens / 1_000_000 * _PRICE_IN_PER_M
            + self.output_tokens / 1_000_000 * _PRICE_OUT_PER_M
        )


def _text_of(message: object) -> str:
    content = getattr(message, "content", None) or []
    return "".join(
        block.text for block in content if getattr(block, "type", None) == "text"
    )


def _client_and_model() -> tuple[anthropic.Anthropic, str]:
    settings = get_settings()
    api_key = settings.anthropic_api_key
    if not api_key or "REPLACE" in api_key:
        raise RuntimeError(
            "ANTHROPIC_API_KEY is not set. Add your key to .env (see .env.example)."
        )
    return anthropic.Anthropic(api_key=api_key), settings.orchestrator_model


def research_events(symbol: str) -> Iterator[dict[str, Any]]:
    """Yield a stream of events while producing the brief.

    Event shapes:
      {"type": "status", "message": str}
      {"type": "tool",   "name": str, "input": dict}
      {"type": "final",  "symbol", "brief", "model", "input_tokens", "output_tokens", "est_cost_usd"}
    """
    symbol = symbol.upper().strip()
    client, model = _client_and_model()

    yield {"type": "status", "message": f"Starting research on {symbol}"}

    runner = client.beta.messages.tool_runner(
        model=model,
        max_tokens=16000,
        system=ORCHESTRATOR_SYSTEM,
        tools=_TOOLS,
        messages=[
            {"role": "user", "content": f"Produce a research brief for the ticker {symbol}."}
        ],
    )

    final_message = None
    input_tokens = 0
    output_tokens = 0
    for message in runner:
        final_message = message
        usage = getattr(message, "usage", None)
        if usage is not None:
            input_tokens += getattr(usage, "input_tokens", 0) or 0
            output_tokens += getattr(usage, "output_tokens", 0) or 0
        for block in getattr(message, "content", None) or []:
            if getattr(block, "type", None) == "tool_use":
                yield {"type": "tool", "name": block.name, "input": getattr(block, "input", {})}

    cost = input_tokens / 1_000_000 * _PRICE_IN_PER_M + output_tokens / 1_000_000 * _PRICE_OUT_PER_M
    yield {
        "type": "final",
        "symbol": symbol,
        "brief": _text_of(final_message) if final_message is not None else "",
        "model": model,
        "input_tokens": input_tokens,
        "output_tokens": output_tokens,
        "est_cost_usd": round(cost, 4),
    }


def research(symbol: str) -> ResearchResult:
    """Produce a research brief for ``symbol`` (drains :func:`research_events`)."""
    result: ResearchResult | None = None
    for event in research_events(symbol):
        if event["type"] == "final":
            result = ResearchResult(
                symbol=event["symbol"],
                brief=event["brief"],
                model=event["model"],
                input_tokens=event["input_tokens"],
                output_tokens=event["output_tokens"],
            )
        elif event["type"] == "error":
            raise RuntimeError(event["message"])
    if result is None:
        raise RuntimeError("Research did not produce a result.")
    return result
