"""In-process news + sentiment tool for the orchestrator.

Wraps the same `agora.providers.news` module the news MCP tool uses.
"""

from __future__ import annotations

import json

from anthropic import beta_tool

from ..providers import news as nd


@beta_tool
def get_recent_news(symbol: str, limit: int = 8) -> str:
    """Recent news headlines for a ticker, each scored for sentiment with VADER,
    plus an overall sentiment label. Use this for the 'Recent news & sentiment'
    section of the brief.
    """
    return json.dumps(nd.get_recent_news(symbol, limit=limit).model_dump(), default=str)


NEWS_TOOLS = [get_recent_news]
