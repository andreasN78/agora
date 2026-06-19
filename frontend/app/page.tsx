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

const SUGGESTED = ["AAPL", "MSFT", "NVDA", "TSLA", "GOOGL", "AMZN", "BTC-USD", "ETH-USD"];

const CAPABILITIES = [
  "Multi-agent orchestration",
  "MCP tools",
  "RAG-ready",
  "News + VADER sentiment",
  "Live market data",
  "Compliance guardrails",
];

const WORKFLOW = [
  { n: "01", title: "Plan", desc: "Lead agent (Claude Opus 4.8) scopes the research." },
  { n: "02", title: "Gather", desc: "Specialists call MCP tools for market data, news & filings." },
  { n: "03", title: "Synthesize", desc: "A cited, guardrailed brief: bull, bear, risks, confidence." },
];

const TEAM = [
  { icon: "🧭", name: "Orchestrator", role: "Plans & delegates" },
  { icon: "📊", name: "Market Data", role: "Quotes, fundamentals, history" },
  { icon: "📰", name: "News & Sentiment", role: "Headlines + VADER scoring" },
  { icon: "🛡️", name: "Risk & Guardrail", role: "Compliance & fact-checks" },
];

const REPORT_SECTIONS = [
  "Snapshot",
  "Business",
  "Bull case",
  "Bear case / risks",
  "What to watch",
  "Confidence",
];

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
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">🏛️</span>
          <span className="brand-name">Agora</span>
          <span className="brand-divider" />
          <span className="brand-sub">Agentic research analyst · equities &amp; crypto</span>
        </div>
        <span className="pill-warn">Educational / research demo — not investment advice</span>
      </header>

      <main className="layout">
        <section className="command">
          <span className="eyebrow">Equity &amp; crypto research</span>
          <h1 className="command-title">
            Institutional-style research on any ticker in ~30 seconds.
          </h1>
          <p className="command-desc">
            A team of AI agents pulls live market data, news sentiment, and filings — then writes a
            cited brief with bull and bear cases, key risks, and a confidence call.
          </p>

          <form className="search" onSubmit={run}>
            <div className="search-field">
              <span className="search-icon" aria-hidden>
                ⌕
              </span>
              <input
                className="search-input"
                value={symbol}
                onChange={(e) => setSymbol(e.target.value)}
                placeholder="Enter a ticker — AAPL, MSFT, BTC-USD…"
                aria-label="Ticker symbol"
                autoFocus
              />
            </div>
            <button className="btn-primary" type="submit" disabled={loading}>
              {loading ? "Researching…" : "Run research"}
            </button>
          </form>

          <div className="command-meta">
            <div className="suggested">
              <span className="meta-label">Suggested</span>
              <div className="pills">
                {SUGGESTED.map((t) => (
                  <button className="pill" key={t} onClick={() => run(undefined, t)} disabled={loading}>
                    {t}
                  </button>
                ))}
              </div>
            </div>
            <div className="caps">
              {CAPABILITIES.map((c) => (
                <span className="tag" key={c}>
                  {c}
                </span>
              ))}
            </div>
          </div>
        </section>

        {error && <div className="error">{error}</div>}

        {idle && (
          <section className="grid3">
            <div className="panel">
              <div className="panel-head">
                <span className="panel-title">Workflow</span>
                <span className="panel-tag">3 steps</span>
              </div>
              <ol className="workflow">
                {WORKFLOW.map((s) => (
                  <li key={s.n}>
                    <span className="wf-n">{s.n}</span>
                    <div>
                      <div className="wf-title">{s.title}</div>
                      <div className="wf-desc">{s.desc}</div>
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            <div className="panel">
              <div className="panel-head">
                <span className="panel-title">Agent team</span>
                <span className="panel-tag">4 agents</span>
              </div>
              <ul className="team">
                {TEAM.map((a) => (
                  <li key={a.name}>
                    <span className="team-icon">{a.icon}</span>
                    <div className="team-text">
                      <div className="team-name">{a.name}</div>
                      <div className="team-role">{a.role}</div>
                    </div>
                    <span className="dot dot-idle" />
                  </li>
                ))}
              </ul>
            </div>

            <div className="panel">
              <div className="panel-head">
                <span className="panel-title">Sample report</span>
                <span className="panel-tag">output</span>
              </div>
              <div className="report-preview">
                <div className="rp-head">
                  <span className="rp-ticker">AAPL</span>
                  <span className="rp-name">Apple Inc.</span>
                  <span className="badge-pos">Confidence: High</span>
                </div>
                <div className="rp-sections">
                  {REPORT_SECTIONS.map((s, i) => (
                    <div className="rp-row" key={s}>
                      <span className="rp-label">{s}</span>
                      <span className="rp-bar" style={{ width: `${88 - i * 9}%` }} />
                    </div>
                  ))}
                </div>
                <div className="rp-foot">Grounded in tool data · cited · not advice</div>
              </div>
            </div>
          </section>
        )}

        {!final && (loading || activities.length > 0) && (
          <section className="panel run">
            <div className="panel-head">
              <span className="panel-title">Live run{symbol ? ` · ${symbol.toUpperCase()}` : ""}</span>
              <span className={`panel-tag ${loading ? "tag-live" : ""}`}>
                {loading ? "running" : "done"}
              </span>
            </div>
            <div className="feed" aria-live="polite">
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
            </div>
          </section>
        )}

        {final && (
          <section className="panel report">
            <article className="brief">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{final.brief}</ReactMarkdown>
            </article>
            <footer className="telemetry">
              {final.model} · {final.input_tokens.toLocaleString()} in /{" "}
              {final.output_tokens.toLocaleString()} out · est. ${final.est_cost_usd.toFixed(4)}
            </footer>
          </section>
        )}
      </main>
    </div>
  );
}
