"""Application configuration, loaded from environment / a local .env file."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

# Resolve .env at the repo root so the CLI/agents work regardless of the current
# working directory (config.py lives at <repo>/src/agora/config.py).
_ENV_FILE = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    """Runtime settings.

    Field names map to upper-case environment variables (e.g. ``orchestrator_model``
    reads ``ORCHESTRATOR_MODEL``). ``anthropic_api_key`` reads ``ANTHROPIC_API_KEY``,
    the same variable the Anthropic SDK uses by default.
    """

    model_config = SettingsConfigDict(env_file=str(_ENV_FILE), extra="ignore", case_sensitive=False)

    # Credentials (the market-data CLI does not need this; the agents do).
    anthropic_api_key: str | None = None

    # Model selection.
    orchestrator_model: str = "claude-opus-4-8"
    specialist_model: str = "claude-haiku-4-5"
    guardrail_model: str = "claude-opus-4-8"

    # SEC EDGAR fair-access policy requires a descriptive User-Agent with contact info.
    sec_user_agent: str = "Agora Research Demo your-email@example.com"

    # Optional news providers (RSS is used when these are unset).
    newsapi_key: str | None = None
    finnhub_key: str | None = None


@lru_cache
def get_settings() -> Settings:
    """Return a cached Settings instance."""
    return Settings()
