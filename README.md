# 🏛️ Agora

**An agentic, MCP-powered AI research analyst for equities & crypto.**

Ask Agora about a ticker and a team of specialized AI agents researches it — market data, news & sentiment, and SEC filings — then synthesizes a **cited, structured research brief**, passed through a built-in safety/guardrail layer before you ever see it.

> ⚠️ **Educational / research demonstration only — NOT investment advice.**
> Agora synthesizes publicly available information to demonstrate agentic-AI engineering. It does **not** provide buy/sell recommendations or personalized financial advice. Markets are risky; always do your own research and consult a licensed professional.

![status](https://img.shields.io/badge/status-under%20construction-orange)
![python](https://img.shields.io/badge/python-3.12-blue)
![llm](https://img.shields.io/badge/LLM-Claude%20Opus%204.8-8A2BE2)
![license](https://img.shields.io/badge/license-MIT-green)

---

## Why Agora?

Most AI portfolio projects stop at "chat with a PDF." Agora is a **production-shaped, multi-agent system** that exercises the full modern AI-engineering stack in a real, regulated domain (financial research):

- 🧠 **Multi-agent orchestration** — a lead analyst plans and delegates to specialists
- 🔌 **Model Context Protocol (MCP)** — tools exposed via a custom, reusable MCP server
- 📚 **RAG** over SEC filings with a vector DB and inline citations
- 📰 **NLP / sentiment** over recent news
- 🛡️ **Guardrails & safety** — a compliance agent enforces disclaimers and checks claims against source data
- 🧪 **Evals** — faithfulness & citation-accuracy scoring
- 📈 **Observability** — token, cost, and latency tracing
- 🚀 **Production deploy** — FastAPI + Docker → Azure Container Apps + CI/CD, Next.js front end

## Architecture

```mermaid
flowchart TD
    U([Ticker / question]) --> O[Orchestrator · Lead Analyst<br/>Claude Opus 4.8]
    O --> M[Market-Data Agent]
    O --> N[News &amp; Sentiment Agent]
    O --> F[Filings · RAG Agent]
    M --> MCP[(Market-Data MCP server<br/>yfinance)]
    N --> NEWS[(News / RSS)]
    F --> VDB[(Vector DB · SEC filings)]
    O --> G[Risk · Guardrail Agent<br/>disclaimers · hallucination check]
    G --> B([📄 Cited research brief])
    O -.eval + trace.-> X[[Evals · Observability]]
```

## Roadmap

- [x] Market-data provider + **MCP server** (quote · fundamentals · price history)
- [x] `agora snapshot <TICKER>` CLI (works with **no API key**)
- [ ] Orchestrator + specialist sub-agents (Claude, tool use)
- [ ] News & sentiment agent
- [ ] RAG over SEC filings (vector DB + citations)
- [ ] Risk / guardrail agent + structured brief
- [ ] Evals (faithfulness + citation accuracy)
- [ ] Observability (token / cost / latency)
- [ ] FastAPI backend (streaming)
- [ ] Next.js front end + live hosted demo
- [ ] Docker + GitHub Actions CI/CD + Azure Container Apps

## Tech stack

| Layer | Tech |
|---|---|
| Language | Python 3.12 |
| LLM / agents | Claude (`anthropic` SDK) — Opus 4.8 orchestrator + Haiku 4.5 specialists |
| Tools | Custom **MCP** server (Model Context Protocol) |
| Data | `yfinance` · SEC EDGAR · RSS news (no keys for v1) |
| RAG | LanceDB + embeddings |
| Backend | FastAPI (streaming) |
| Front end | Next.js |
| Deploy | Docker · GitHub Actions · Azure Container Apps |

## Quickstart

```bash
# 1. Create and activate a virtual environment
python -m venv .venv
.venv\Scripts\activate        # Windows
# source .venv/bin/activate   # macOS / Linux

# 2. Install
pip install -e .

# 3. Try it — no API key required for market data:
agora snapshot AAPL
```

For the AI agents (Phase 2+), copy `.env.example` → `.env` and add your `ANTHROPIC_API_KEY`.

### Run the MCP server

```bash
python -m agora.mcp_servers.market_data_server
```

Exposes `get_quote`, `get_fundamentals`, `get_price_history`, and `get_snapshot` over MCP — usable by Agora's agents or any MCP-compatible client.

## Project status

🚧 **Under active construction.** Phase 1 (foundations + market-data MCP + CLI) is in place; the agent layer is next. See the roadmap above.

## License

[MIT](LICENSE) — built by [Andreas Neofytou](https://www.linkedin.com/in/andreas-neofytou).
