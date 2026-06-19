"""FastAPI app exposing Agora over HTTP.

  GET /health                      -> liveness
  GET /api/snapshot?symbol=AAPL    -> market-data snapshot (JSON, no LLM)
  GET /api/research?symbol=AAPL    -> streaming research brief (Server-Sent Events)

Run locally:
    uvicorn agora.api.main:app --reload --port 8000
"""

from __future__ import annotations

import json
import queue
import threading

import anyio
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sse_starlette.sse import EventSourceResponse

from ..orchestrator import research_events
from ..providers import market_data as md

_DISCLAIMER = "Educational / research demonstration only - not investment advice."

app = FastAPI(
    title="Agora API",
    description="Agentic fintech research analyst. " + _DISCLAIMER,
    version="0.1.0",
)

# Demo CORS: allow any origin so the Next.js dev server can call it. Tighten for prod.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["GET"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}


@app.get("/")
def root() -> dict:
    return {
        "name": "Agora API",
        "disclaimer": _DISCLAIMER,
        "endpoints": [
            "/health",
            "/api/snapshot?symbol=AAPL",
            "/api/research?symbol=AAPL  (Server-Sent Events)",
        ],
    }


@app.get("/api/snapshot")
def snapshot(symbol: str) -> dict:
    try:
        return md.get_snapshot(symbol).model_dump()
    except md.MarketDataError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.get("/api/research")
async def research(symbol: str) -> EventSourceResponse:
    """Stream research progress + the final brief as Server-Sent Events.

    The orchestrator is synchronous, so it runs in a worker thread that pushes
    events onto a thread-safe queue; the async publisher drains the queue.
    """
    events: queue.Queue = queue.Queue(maxsize=128)
    sentinel = object()

    def worker() -> None:
        try:
            for event in research_events(symbol):
                events.put(event)
        except Exception as exc:  # noqa: BLE001 - surface failures to the client
            events.put({"type": "error", "message": str(exc)})
        finally:
            events.put(sentinel)

    threading.Thread(target=worker, daemon=True).start()

    async def event_publisher():
        while True:
            event = await anyio.to_thread.run_sync(events.get)
            if event is sentinel:
                break
            yield {"event": event["type"], "data": json.dumps(event)}

    return EventSourceResponse(event_publisher())
