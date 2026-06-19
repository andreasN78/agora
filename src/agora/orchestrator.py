"""The Agora orchestrator (lead analyst).

Gives the market-data tools to Claude via the SDK tool runner and asks the model
to produce a structured research brief. Runs synchronously and in-process for
robustness (the MCP server remains available as a standalone artifact).
"""

from __future__ import annotations

from dataclasses import dataclass

import anthropic

from .agents.market_tools import MARKET_TOOLS
from .agents.news_tools import NEWS_TOOLS
from .agents.prompts import ORCHESTRATOR_SYSTEM
from .config import get_settings

# Rough cost estimate using Claude Opus 4.8 list pricing ($ per 1M tokens).
_PRICE_IN_PER_M = 5.0
_PRICE_OUT_PER_M = 25.0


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


def research(symbol: str) -> ResearchResult:
    """Produce a research brief for ``symbol`` using the orchestrator + tools."""
    symbol = symbol.upper().strip()
    settings = get_settings()
    api_key = settings.anthropic_api_key
    if not api_key or "REPLACE" in api_key:
        raise RuntimeError(
            "ANTHROPIC_API_KEY is not set. Add your key to .env (see .env.example)."
        )

    client = anthropic.Anthropic(api_key=api_key)
    model = settings.orchestrator_model

    runner = client.beta.messages.tool_runner(
        model=model,
        max_tokens=16000,
        system=ORCHESTRATOR_SYSTEM,
        tools=MARKET_TOOLS + NEWS_TOOLS,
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

    return ResearchResult(
        symbol=symbol,
        brief=_text_of(final_message) if final_message is not None else "",
        model=model,
        input_tokens=input_tokens,
        output_tokens=output_tokens,
    )
