"use client";

import { useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "http://127.0.0.1:8000";

type Activity = { kind: "status" | "tool"; label: string; detail?: string };
type Final = {
  brief: string;
  model: string;
  input_tokens: number;
  output_tokens: number;
  est_cost_usd: number;
};

const TOOL_LABELS: Record<string, string> = {
  get_snapshot: "Fetching market snapshot",
  get_quote: "Fetching quote",
  get_fundamentals: "Fetching fundamentals",
  get_company_profile: "Fetching company profile",
  get_price_history: "Fetching price history",
  get_recent_news: "Reading recent news + scoring sentiment (VADER)",
};

const EXAMPLES = ["AAPL", "MSFT", "NVDA", "TSLA", "GOOGL", "BTC-USD"];
const FEATURES = [
  "Multi-agent orchestration",
  "Custom MCP tools",
  "RAG-ready",
  "News + VADER sentiment",
  "Live market data",
  "Compliance guardrails",
];
const STEPS = [
  { icon: "🧭", title: "Plan", desc: "A lead agent (Claude Opus 4.8) plans the research." },
  { icon: "🛠️", title: "Gather", desc: "Specialist agents pull market data, news & filings via MCP tools." },
  { icon: "📄", title: "Brief", desc: "A cited, guardrailed brief: bull, bear, risks, confidence." },
];
const AGENTS = ["🧭 Orchestrator", "📊 Market Data", "📰 News & Sentiment", "🛡️ Guardrail"];

export default function Home() {
  const [symbol, setSymbol] = useState("AAPL");
  const [activities, setActivities] = useState<Activity[]>([]);
  const [final, setFinal] = useState<Final | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const esRef = useRef<EventSource | null>(null);
  const doneRef = useRef(false);

  function run(e?: React.FormEvent, symbolOverride?: string) {
    e?.preventDefault();
    const sym = (symbolOverride ?? symbol).trim().toUpperCase();
    if (!sym || loading) return;
    if (symbolOverride) setSymbol(symbolOverride);

    esRef.current?.close();
    doneRef.current = false;
    setActivities([]);
    setFinal(null);
    setError(null);
    setLoading(true);

    const es = new EventSource(`${API_BASE}/api/research?symbol=${encodeURIComponent(sym)}`);
    esRef.current = es;

    es.addEventListener("status", (ev) => {
      const d = JSON.parse((ev as MessageEvent).data);
      setActivities((a) => [...a, { kind: "status", label: d.message }]);
    });

    es.addEventListener("tool", (ev) => {
      const d = JSON.parse((ev as MessageEvent).data);
      setActivities((a) => [
        ...a,
        { kind: "tool", label: TOOL_LABELS[d.name] ?? d.name, detail: d.input?.symbol },
      ]);
    });

    es.addEventListener("final", (ev) => {
      const d = JSON.parse((ev as MessageEvent).data) as Final;
      doneRef.current = true;
      setFinal(d);
      setLoading(false);
      es.close();
    });

    es.addEventListener("error", (ev) => {
      if (doneRef.current) return; // normal close after the final event
      let msg = `Could not reach the API at ${API_BASE}. Is the backend running?`;
      const data = (ev as MessageEvent).data;
      if (data) {
        try {
          msg = JSON.parse(data).message ?? msg;
        } catch {
          /* keep default */
        }
      }
      setError(msg);
      setLoading(false);
      es.close();
    });
  }

  const idle = !loading && !final && activities.length === 0 && !error;

  return (
    <main className="container">
      <header className="header">
        <h1 className="logo">🏛️ Agora</h1>
        <p className="tagline">Agentic AI research analyst for equities &amp; crypto</p>
        <p className="disclaimer">Educational / research demo — not investment advice</p>
      </header>

      <form className="searchbar" onSubmit={run}>
        <input
          className="input"
          value={symbol}
          onChange={(e) => setSymbol(e.target.value)}
          placeholder="Ticker — e.g. AAPL, MSFT, BTC-USD"
          aria-label="Ticker symbol"
          autoFocus
        />
        <button className="button" type="submit" disabled={loading}>
          {loading ? "Researching…" : "Research"}
        </button>
      </form>

      {error && <div className="error">{error}</div>}

      {idle && (
        <section className="landing">
          <div className="chips">
            {FEATURES.map((f) => (
              <span className="chip" key={f}>
                {f}
              </span>
            ))}
          </div>

          <div className="examples">
            <span className="examples-label">Try a ticker</span>
            <div className="pills">
              {EXAMPLES.map((t) => (
                <button className="pill" key={t} onClick={() => run(undefined, t)}>
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="steps">
            {STEPS.map((s, i) => (
              <div className="step" key={s.title}>
                <div className="step-icon">{s.icon}</div>
                <div className="step-num">Step {i + 1}</div>
                <div className="step-title">{s.title}</div>
                <div className="step-desc">{s.desc}</div>
              </div>
            ))}
          </div>

          <div className="agents">
            <span className="agents-label">The agent team</span>
            <div className="agent-row">
              {AGENTS.map((a) => (
                <span className="agent" key={a}>
                  {a}
                </span>
              ))}
            </div>
          </div>
        </section>
      )}

      {(activities.length > 0 || loading) && (
        <section className="feed" aria-live="polite">
          {activities.map((a, i) => (
            <div className={`feed-item ${a.kind}`} key={i}>
              <span className="dot" />
              <span className="feed-label">
                {a.label}
                {a.detail ? ` (${a.detail})` : ""}
              </span>
            </div>
          ))}
          {loading && (
            <div className="feed-item working">
              <span className="dot spin" />
              <span className="feed-label">Synthesizing brief…</span>
            </div>
          )}
        </section>
      )}

      {final && (
        <article className="brief">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{final.brief}</ReactMarkdown>
          <footer className="telemetry">
            {final.model} · {final.input_tokens.toLocaleString()} in /{" "}
            {final.output_tokens.toLocaleString()} out · est. ${final.est_cost_usd.toFixed(4)}
          </footer>
        </article>
      )}
    </main>
  );
}
