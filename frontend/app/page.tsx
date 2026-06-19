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

export default function Home() {
  const [symbol, setSymbol] = useState("AAPL");
  const [activities, setActivities] = useState<Activity[]>([]);
  const [final, setFinal] = useState<Final | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const esRef = useRef<EventSource | null>(null);
  const doneRef = useRef(false);

  function run(e?: React.FormEvent) {
    e?.preventDefault();
    const sym = symbol.trim().toUpperCase();
    if (!sym || loading) return;

    esRef.current?.close();
    doneRef.current = false;
    setActivities([]);
    setFinal(null);
    setError(null);
    setLoading(true);

    const es = new EventSource(
      `${API_BASE}/api/research?symbol=${encodeURIComponent(sym)}`,
    );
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
            {final.output_tokens.toLocaleString()} out · est. $
            {final.est_cost_usd.toFixed(4)}
          </footer>
        </article>
      )}
    </main>
  );
}
