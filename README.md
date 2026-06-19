# 🏛️ Agora

**An agentic AI research analyst for equities & crypto.** Enter a ticker; a Claude-powered analyst pulls live market data and recent news, scores sentiment, and streams back a **cited, structured research brief** — bull case, bear case, risks, and a confidence call — in about 30 seconds.

> ⚠️ **Educational / research demonstration only — NOT investment advice.**
> Agora synthesizes publicly available information to demonstrate agentic-AI engineering. It does **not** provide buy/sell recommendations or personalized financial advice. Markets are risky; always do your own research and consult a licensed professional.

![status](https://img.shields.io/badge/status-active%20development-2bd4a7)
![python](https://img.shields.io/badge/python-3.12-4f9dff)
![next](https://img.shields.io/badge/Next.js-14.2-000000)
![llm](https://img.shields.io/badge/LLM-Claude%20Opus%204.8-8A2BE2)
![license](https://img.shields.io/badge/license-MIT-green)

![Agora research console](docs/cockpit.png)

---

## What it is

Most AI portfolio projects stop at "chat with a PDF." Agora is a **production-shaped agentic system** in a real, regulated domain (financial research). A lead agent on **Claude Opus 4.8** plans the work and calls tools served over the **Model Context Protocol (MCP)** to gather evidence, then writes a brief that is grounded in the retrieved data and passed through a compliance/guardrail layer.

## What works today

- 🧠 **Agentic orchestration** on Claude Opus 4.8 via the `anthropic` SDK tool runner
- 🔌 **Custom MCP server** (Model Context Protocol) exposing market-data tools to any MCP client
- 📊 **Live market data** — price, fundamentals, history (yfinance, no API key)
- 📰 **News + sentiment** — recent headlines scored with **VADER**
- 🛡️ **Compliance guardrails** — grounded in tool data, "not investment advice" enforced, no invented numbers
- ⚡ **Streaming API** — `FastAPI` server-sent events (watch the agent work in real time)
- 🖥️ **Next.js "Research Floor" UI** — command bar, live agent pipeline, analyst tear-sheet dossier
- 🧰 **CLI** — `agora snapshot` (no key) and `agora research` · 🧪 tests · cost/latency telemetry

## Architecture

```mermaid
flowchart TD
    U([Ticker]) --> O[Orchestrator · Claude Opus 4.8<br/>plans, delegates, tool use]
    O --> MD[Market-data tools]
    O --> NS[News + VADER sentiment]
    MD --> MCP[(Market-Data MCP server<br/>yfinance)]
    NS --> NEWS[(Yahoo Finance news)]
    O --> G[Guardrail / compliance<br/>grounding · disclaimers]
    G --> B([📄 Cited research brief])
    O -. roadmap .-> F[Filings · RAG · vector DB]
    O -. roadmap .-> E[Evals · observability dashboard]
```

## Tech stack

| Layer | Tech |
|---|---|
| Language | Python 3.12 |
| LLM / agents | Claude (`anthropic` SDK) — `claude-opus-4-8` orchestrator; `claude-haiku-4-5` for specialist calls |
| Tools | Custom **MCP** server (Model Context Protocol) + in-process tool runner |
| Data | `yfinance` (market data) · Yahoo Finance news · VADER sentiment |
| Backend | **FastAPI** with streaming (SSE) |
| Front end | **Next.js** (TypeScript, App Router) |
| Quality | `pytest`, `ruff`, `mypy` |

## Quickstart

```bash
# 1. Backend — create a venv and install
python -m venv .venv
.venv\Scripts\activate            # Windows  (use: source .venv/bin/activate on macOS/Linux)
pip install -e ".[api]"

# 2. Try the CLI — no API key needed for market data
agora snapshot AAPL

# 3. For the AI brief, add your key, then run research
copy .env.example .env            # then put your ANTHROPIC_API_KEY in .env
agora research AAPL
```

### Run the streaming API

```bash
uvicorn agora.api.main:app --port 8000
# GET /api/snapshot?symbol=AAPL   (JSON, no LLM)
# GET /api/research?symbol=AAPL   (Server-Sent Events: status -> tool calls -> brief)
```

### Run the web UI

```bash
cd frontend
npm install
npm run dev                        # http://localhost:3000  (expects the API on :8000)
```

### Run the MCP server standalone

```bash
python -m agora.mcp_servers.market_data_server
```

Exposes `get_quote`, `get_fundamentals`, `get_company_profile`, `get_price_history`, `get_snapshot`, and `get_recent_news` — usable by Agora's agents or any MCP-compatible client.

## Roadmap

- [ ] **RAG over SEC filings** — EDGAR ingestion → vector DB → inline citations (the architecture is wired for it)
- [ ] **Dedicated guardrail agent** + machine-readable structured brief
- [ ] **Evals** — faithfulness & citation-accuracy scoring
- [ ] **Observability dashboard** — token / cost / latency
- [ ] **Deploy** — Docker + GitHub Actions CI/CD → Azure Container Apps + hosted demo

## License

[MIT](LICENSE) — built by [Andreas Neofytou](https://www.linkedin.com/in/andreas-neofytou).
