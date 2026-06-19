"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "http://127.0.0.1:8000";

type Activity = { kind: "status" | "tool"; label: string; detail?: string };
type Final = {
  symbol?: string;
  brief: string;
  model: string;
  input_tokens: number;
  output_tokens: number;
  est_cost_usd: number;
};
type Phase = "idle" | "plan" | "gather" | "synthesize" | "done";
type Mkt = {
  symbol: string;
  label: string;
  price: number | null;
  changePct: number | null;
  status: "loading" | "ok" | "err";
};

const TOOL_LABELS: Record<string, string> = {
  get_snapshot: "market snapshot",
  get_quote: "quote",
  get_fundamentals: "fundamentals",
  get_company_profile: "company profile",
  get_price_history: "price history",
  get_recent_news: "news + VADER sentiment",
};

const NEWS_TOOLS = new Set(["get_recent_news"]);

const EQUITIES = ["AAPL", "MSFT", "NVDA", "TSLA", "GOOGL", "AMZN"];
const CRYPTO = ["BTC-USD", "ETH-USD", "SOL-USD", "XRP-USD"];

const MARKET_INIT: Mkt[] = [
  { symbol: "AAPL", label: "AAPL", price: null, changePct: null, status: "loading" },
  { symbol: "MSFT", label: "MSFT", price: null, changePct: null, status: "loading" },
  { symbol: "NVDA", label: "NVDA", price: null, changePct: null, status: "loading" },
  { symbol: "BTC-USD", label: "BTC", price: null, changePct: null, status: "loading" },
];

const CAPS = ["MCP tools", "RAG", "VADER sentiment", "Guardrails"];

const STAGES = [
  { key: "plan", label: "Plan" },
  { key: "gather", label: "Gather" },
  { key: "synthesize", label: "Synthesize" },
  { key: "brief", label: "Brief" },
];

const PHASE_LABEL: Record<Phase, string> = {
  idle: "Standby",
  plan: "Planning",
  gather: "Gathering sources",
  synthesize: "Synthesizing",
  done: "Complete",
};

const SAMPLE = {
  bull: ["Gross margin ~48%, net ~27%", "Services mix expanding on ~$451B revenue"],
  bear: ["~36x trailing P/E — priced for execution", "Hardware demand is cyclical"],
  risk: ["China supply-chain & export exposure"],
  watch: ["Earnings: services growth", "52-wk high $317.40 as resistance"],
};
const SPARK = [37, 39, 38, 41, 40, 43, 45, 44, 47, 46, 50, 49, 53, 55];

function Icon({ name, size = 16 }: { name: string; size?: number }) {
  const p = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  switch (name) {
    case "market":
      return (
        <svg {...p}>
          <path d="M3 3v18h18" />
          <path d="M7 15l3-4 3 3 4-6" />
        </svg>
      );
    case "news":
      return (
        <svg {...p}>
          <rect x="4" y="4" width="16" height="16" rx="1.5" />
          <path d="M8 9h8M8 13h8M8 17h5" />
        </svg>
      );
    case "file":
      return (
        <svg {...p}>
          <path d="M7 3h7l4 4v14H7z" />
          <path d="M14 3v4h4" />
        </svg>
      );
    case "check":
      return (
        <svg {...p}>
          <path d="M5 12l4 4 10-10" />
        </svg>
      );
    case "search":
      return (
        <svg {...p}>
          <circle cx="11" cy="11" r="7" />
          <path d="M21 21l-4.3-4.3" />
        </svg>
      );
    default:
      return null;
  }
}

function Sparkline({ data, up = true, w = 104, h = 30 }: { data: number[]; up?: boolean; w?: number; h?: number }) {
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const pts = data
    .map((v, i) => {
      const x = (i / (data.length - 1)) * w;
      const y = h - ((v - min) / range) * (h - 4) - 2;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} fill="none" preserveAspectRatio="none">
      <polyline
        points={pts}
        stroke={up ? "var(--up)" : "var(--down)"}
        strokeWidth="1.5"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

function num(n: number | null, max = false): string {
  if (n === null || Number.isNaN(n)) return "—";
  if (max && Math.abs(n) >= 1000) return n.toLocaleString(undefined, { maximumFractionDigits: 0 });
  return n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function DossierBlock({ kind, title, items }: { kind: string; title: string; items: string[] }) {
  return (
    <div className={`db db-${kind}`}>
      <div className="db-title">
        <span className="db-mark" />
        {title}
      </div>
      <ul>
        {items.map((it, i) => (
          <li key={i}>{it}</li>
        ))}
      </ul>
    </div>
  );
}

export default function Home() {
  const [symbol, setSymbol] = useState("AAPL");
  const [mode, setMode] = useState<"equities" | "crypto">("equities");
  const [activities, setActivities] = useState<Activity[]>([]);
  const [final, setFinal] = useState<Final | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [sources, setSources] = useState<{ market: boolean; news: boolean }>({
    market: false,
    news: false,
  });
  const [market, setMarket] = useState<Mkt[]>(MARKET_INIT);

  const esRef = useRef<EventSource | null>(null);
  const doneRef = useRef(false);
  const synthTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Live market strip — uses the existing /api/snapshot endpoint, fills in progressively.
  useEffect(() => {
    const ctrl = new AbortController();
    MARKET_INIT.forEach((m) => {
      fetch(`${API_BASE}/api/snapshot?symbol=${encodeURIComponent(m.symbol)}`, { signal: ctrl.signal })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error("bad status"))))
        .then((d) => {
          const q = d.quote ?? {};
          setMarket((prev) =>
            prev.map((x) =>
              x.symbol === m.symbol
                ? { ...x, price: q.price ?? null, changePct: q.change_percent ?? null, status: "ok" }
                : x,
            ),
          );
        })
        .catch(() => {
          setMarket((prev) => prev.map((x) => (x.symbol === m.symbol ? { ...x, status: "err" } : x)));
        });
    });
    return () => ctrl.abort();
  }, []);

  function run(e?: React.FormEvent, symbolOverride?: string) {
    e?.preventDefault();
    const sym = (symbolOverride ?? symbol).trim().toUpperCase();
    if (!sym || loading) return;
    if (symbolOverride) setSymbol(symbolOverride);

    esRef.current?.close();
    if (synthTimer.current) clearTimeout(synthTimer.current);
    doneRef.current = false;
    setActivities([]);
    setFinal(null);
    setError(null);
    setLoading(true);
    setPhase("plan");
    setSources({ market: false, news: false });

    const es = new EventSource(`${API_BASE}/api/research?symbol=${encodeURIComponent(sym)}`);
    esRef.current = es;

    es.addEventListener("status", (ev) => {
      const d = JSON.parse((ev as MessageEvent).data);
      setPhase("plan");
      setActivities((a) => [...a, { kind: "status", label: d.message }]);
    });

    es.addEventListener("tool", (ev) => {
      const d = JSON.parse((ev as MessageEvent).data);
      setPhase("gather");
      setSources((s) => (NEWS_TOOLS.has(d.name) ? { ...s, news: true } : { ...s, market: true }));
      setActivities((a) => [
        ...a,
        { kind: "tool", label: TOOL_LABELS[d.name] ?? d.name, detail: d.input?.symbol },
      ]);
      if (synthTimer.current) clearTimeout(synthTimer.current);
      synthTimer.current = setTimeout(
        () => setPhase((p) => (p === "gather" ? "synthesize" : p)),
        1600,
      );
    });

    es.addEventListener("final", (ev) => {
      const d = JSON.parse((ev as MessageEvent).data) as Final;
      doneRef.current = true;
      if (synthTimer.current) clearTimeout(synthTimer.current);
      setFinal(d);
      setPhase("done");
      setLoading(false);
      es.close();
    });

    es.addEventListener("error", (ev) => {
      if (doneRef.current) return;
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
      setPhase("idle");
      es.close();
    });
  }

  const suggested = mode === "equities" ? EQUITIES : CRYPTO;
  const order: Record<Phase, number> = { idle: -1, plan: 0, gather: 1, synthesize: 2, done: 3 };
  const cur = order[phase];
  const stageStatus = (i: number): "done" | "active" | "pending" => {
    if (cur < 0) return "pending";
    if (cur > i) return "done";
    if (cur === i) return phase === "done" ? "done" : "active";
    return "pending";
  };

  return (
    <div className="floor">
      <header className="hdr">
        <div className="hdr-brand">
          <span className="hdr-logo">AGORA</span>
          <span className="hdr-floor">Research Floor</span>
        </div>
        <div className="hdr-mid">
          <span className="desk-status">
            <span className="status-dot" />
            Desk live
          </span>
        </div>
        <div className="hdr-compliance">Educational / research — not investment advice</div>
      </header>

      <div className="strip" aria-label="Market strip">
        {market.map((m) => {
          const up = (m.changePct ?? 0) >= 0;
          return (
            <button
              key={m.symbol}
              className="strip-item"
              onClick={() => run(undefined, m.symbol)}
              disabled={loading}
              title={`Research ${m.symbol}`}
            >
              <span className="strip-sym">{m.label}</span>
              <span className="strip-px">{m.status === "ok" ? num(m.price) : m.status === "err" ? "—" : ""}</span>
              {m.status === "ok" && m.changePct !== null && (
                <span className={`strip-chg ${up ? "up" : "down"}`}>
                  {up ? "▲" : "▼"} {Math.abs(m.changePct).toFixed(2)}%
                </span>
              )}
              {m.status === "loading" && <span className="strip-skel" />}
            </button>
          );
        })}
        <span className="strip-note">live · /api/snapshot</span>
      </div>

      <main className="console">
        <section className="cmd-block">
          <form className="cmd" onSubmit={run}>
            <span className="cmd-icon" aria-hidden>
              <Icon name="search" size={18} />
            </span>
            <input
              className="cmd-input"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              placeholder="Enter ticker — run research"
              aria-label="Ticker symbol"
              spellCheck={false}
              autoFocus
            />
            <div className="seg" role="group" aria-label="Asset class">
              <button
                type="button"
                className={mode === "equities" ? "seg-on" : ""}
                onClick={() => setMode("equities")}
              >
                Equities
              </button>
              <button
                type="button"
                className={mode === "crypto" ? "seg-on" : ""}
                onClick={() => setMode("crypto")}
              >
                Crypto
              </button>
            </div>
            <button className="cmd-run" type="submit" disabled={loading}>
              {loading ? "Running" : "Run"}
              <kbd>↵</kbd>
            </button>
          </form>

          <div className="deck-row">
            <div className="shortcuts">
              <span className="rowlabel">Shortcuts</span>
              {suggested.map((t) => (
                <button key={t} className="shortcut" onClick={() => run(undefined, t)} disabled={loading}>
                  {t}
                </button>
              ))}
            </div>
            <div className="caps">
              {CAPS.map((c) => (
                <span key={c} className="cap">
                  <span className="cap-dot" />
                  {c}
                </span>
              ))}
            </div>
          </div>
        </section>

        <section className="deck">
          <div className="pipeline">
            <div className="pipeline-head">
              <span className="rowlabel">Research pipeline</span>
              <span className={`phase-chip phase-${phase}`}>{PHASE_LABEL[phase]}</span>
            </div>
            <div className="track">
              {STAGES.map((s, i) => (
                <Fragment key={s.key}>
                  {i > 0 && <div className={`conn ${stageStatus(i) !== "pending" ? "conn-on" : ""}`} />}
                  <div className={`node node-${stageStatus(i)}`}>
                    <span className="node-dot">
                      {stageStatus(i) === "done" ? <Icon name="check" size={12} /> : i + 1}
                    </span>
                    <span className="node-label">{s.label}</span>
                  </div>
                </Fragment>
              ))}
            </div>
            <div className="sources">
              <span className="rowlabel">Evidence</span>
              <span className={`src ${sources.market ? "src-on" : ""}`}>
                <Icon name="market" size={13} /> Market data
              </span>
              <span className={`src ${sources.news ? "src-on" : ""}`}>
                <Icon name="news" size={13} /> News + VADER
              </span>
              <span className="src src-soon">
                <Icon name="file" size={13} /> Filings · RAG <em>soon</em>
              </span>
            </div>
          </div>

          {error && <div className="error">{error}</div>}

          {(loading || activities.length > 0) && (
            <div className="ops">
              <div className="ops-head">
                <span className="rowlabel">Live log</span>
                {loading && (
                  <span className="ops-live">
                    <span className="status-dot" /> running
                  </span>
                )}
              </div>
              <div className="ops-body">
                {activities.slice(-6).map((a, i) => (
                  <div key={i} className={`ops-line ops-${a.kind}`}>
                    <span className="ops-caret">›</span>
                    {a.kind === "tool" ? "fetch " : ""}
                    {a.label}
                    {a.detail ? ` · ${a.detail}` : ""}
                  </div>
                ))}
                {loading && (
                  <div className="ops-line ops-active">
                    <span className="ops-caret">▸</span> synthesizing brief…
                  </div>
                )}
              </div>
            </div>
          )}
        </section>

        <aside className="dossier" aria-live="polite">
          {!loading && !final && (
            <div className="ts">
              <div className="ts-head">
                <div className="ts-id">
                  <span className="ts-ticker">AAPL</span>
                  <span className="ts-name">Apple Inc.</span>
                </div>
                <span className="ts-class">EQUITY</span>
                <span className="ts-conf">Confidence · High</span>
              </div>
              <div className="ts-spark">
                <Sparkline data={SPARK} up />
                <span className="ts-spark-meta up">6M +24%</span>
                <span className="ts-sample">SAMPLE</span>
              </div>
              <div className="ts-blocks">
                <DossierBlock kind="bull" title="Bull" items={SAMPLE.bull} />
                <DossierBlock kind="bear" title="Bear" items={SAMPLE.bear} />
                <DossierBlock kind="risk" title="Risks" items={SAMPLE.risk} />
                <DossierBlock kind="watch" title="Watch" items={SAMPLE.watch} />
              </div>
              <div className="ts-cite">
                <span className="cite-mark" /> market data · 6 news (VADER +0.09) · filings
              </div>
            </div>
          )}

          {loading && (
            <div className="ts ts-skel">
              <div className="ts-head">
                <div className="ts-id">
                  <span className="ts-ticker">{symbol.toUpperCase()}</span>
                  <span className="ts-name">compiling dossier</span>
                </div>
                <span className="ts-class">{mode === "crypto" ? "CRYPTO" : "EQUITY"}</span>
                <span className="ts-conf ts-conf-run">{PHASE_LABEL[phase]}…</span>
              </div>
              <div className="sk sk-spark" />
              <div className="ts-blocks">
                {["bull", "bear", "risk", "watch"].map((k) => (
                  <div className={`db db-${k}`} key={k}>
                    <div className="db-title">
                      <span className="db-mark" />
                      {k[0].toUpperCase() + k.slice(1)}
                    </div>
                    <div className="sk sk-line" />
                    <div className="sk sk-line sk-short" />
                  </div>
                ))}
              </div>
            </div>
          )}

          {final && (
            <div className="ts">
              <div className="ts-head">
                <div className="ts-id">
                  <span className="ts-ticker">{(final.symbol ?? symbol).toUpperCase()}</span>
                  <span className="ts-name">research brief</span>
                </div>
                <span className="ts-class">BRIEF</span>
                <span className="ts-conf ts-conf-done">
                  <Icon name="check" size={12} /> Complete
                </span>
              </div>
              <article className="ts-brief">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{final.brief}</ReactMarkdown>
              </article>
              <div className="ts-cite">
                <span className="cite-mark" /> {final.model} · {final.input_tokens.toLocaleString()} in /{" "}
                {final.output_tokens.toLocaleString()} out · ${final.est_cost_usd.toFixed(4)}
              </div>
            </div>
          )}
        </aside>
      </main>
    </div>
  );
}
