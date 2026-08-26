import { StrictMode, useCallback, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
type Positions = Record<string, number>;
type Processing = { state: "idle" | "running" | "completed" | "failed"; totalRows: number; expectedRows: number | null; accepted: number; rejected: number; delivered: number; duplicates: number; permanentlyFailed: number; elapsedMs: number };
type LiveEvent = { timestamp: string; event_id?: string; symbol?: string; transaction_type?: string; quantity?: number; outcome: "accepted" | "duplicate" | "rejected"; position?: number; reason?: string };
type Stats = { accepted: number; symbols: number; duplicates: number; rejected: number; processing: Processing; recentEvents: LiveEvent[] };
type SortKey = "symbol" | "position";
function direction(position: number) { return position > 0 ? "LONG" : position < 0 ? "SHORT" : "FLAT"; }
function App() {
  const [positions, setPositions] = useState<Positions>({});
  const [stats, setStats] = useState<Stats>({ accepted: 0, symbols: 0, duplicates: 0, rejected: 0, processing: { state: "idle", totalRows: 0, expectedRows: null, accepted: 0, rejected: 0, delivered: 0, duplicates: 0, permanentlyFailed: 0, elapsedMs: 0 }, recentEvents: [] });
  const [events, setEvents] = useState<LiveEvent[]>([]);
  const [online, setOnline] = useState(false);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("position");
  const [descending, setDescending] = useState(true);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const refresh = useCallback(async () => {
    try {
      const [positionResponse, statsResponse] = await Promise.all([fetch("/api/position"), fetch("/api/stats")]);
      if (!positionResponse.ok || !statsResponse.ok) throw new Error("Service response was not successful");
      setPositions(await positionResponse.json() as Positions);
      const nextStats = await statsResponse.json() as Stats; setStats(nextStats); setEvents((current) => current.length ? current : nextStats.recentEvents);
      setOnline(true);
      setUpdatedAt(new Date());
    } catch { setOnline(false); } finally { setLoading(false); }
  }, []);
  useEffect(() => { void refresh(); const timer = window.setInterval(() => void refresh(), 1500); return () => window.clearInterval(timer); }, [refresh]);
  useEffect(() => {
    const stream = new EventSource("/api/events/stream");
    stream.addEventListener("order-event", (message) => { const event = JSON.parse((message as MessageEvent<string>).data) as LiveEvent; setEvents((current) => [event, ...current.filter((item) => item.timestamp !== event.timestamp)].slice(0, 100)); void refresh(); });
    stream.addEventListener("processing", (message) => { const processing = JSON.parse((message as MessageEvent<string>).data) as Processing; setStats((current) => ({ ...current, processing })); });
    stream.onerror = () => setOnline(false);
    stream.onopen = () => setOnline(true);
    return () => stream.close();
  }, [refresh]);
  const rows = useMemo(() => Object.entries(positions).filter(([symbol]) => symbol.toLowerCase().includes(query.trim().toLowerCase())).sort((a, b) => {
    const comparison = sortKey === "symbol" ? a[0].localeCompare(b[0]) : a[1] - b[1];
    return descending ? -comparison : comparison;
  }), [positions, query, sortKey, descending]);
  const values = Object.values(positions);
  const summary = { exposure: values.reduce((sum, value) => sum + Math.abs(value), 0) };
  const largestLong = Object.entries(positions).filter(([, value]) => value > 0).sort((a, b) => b[1] - a[1])[0];
  const largestShort = Object.entries(positions).filter(([, value]) => value < 0).sort((a, b) => a[1] - b[1])[0];
  const effectiveRate = stats.processing.elapsedMs > 0 ? stats.processing.totalRows / (stats.processing.elapsedMs / 1000) : 0;
  const progress = stats.processing.expectedRows ? Math.min(100, stats.processing.totalRows / stats.processing.expectedRows * 100) : stats.processing.state === "completed" ? 100 : 0;
  const processingLabel = stats.processing.state === "running" ? "PROCESSING" : stats.processing.state === "completed" ? "COMPLETED" : stats.processing.state === "failed" ? "FAILED" : "IDLE";
  const changeSort = (key: SortKey) => { if (key === sortKey) setDescending((value) => !value); else { setSortKey(key); setDescending(key === "position"); } };
  return <main className="min-h-screen">
    <header className="console-header border-b border-slate-800 bg-slate-950/95">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-5">
        <div><div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[.22em] brand-label"><span className="h-px w-7 brand-rule"></span>Indo Thai Securities</div><h1 className="mt-2 text-xl font-semibold tracking-tight sm:text-2xl">Order Operations</h1></div>
        <div className="flex items-center gap-3"><span className="hidden text-xs text-slate-500 sm:inline">{updatedAt ? "Last sync: " + updatedAt.toLocaleTimeString() : "Waiting for service"}</span><button onClick={() => void refresh()} className="rounded-md border border-slate-700 px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-slate-500 hover:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500">Refresh</button><span className={"flex items-center gap-2 rounded-full border px-3 py-2 text-xs font-bold " + (online ? "border-emerald-800 bg-emerald-950/60 text-emerald-300" : "border-rose-900 bg-rose-950/60 text-rose-300")}><span className={"h-2 w-2 rounded-full " + (online ? "live-dot bg-emerald-400" : "bg-rose-500")}></span>{online ? "OPERATIONAL" : "OFFLINE"}</span></div>
      </div>
    </header>
    <nav className="app-navigation" aria-label="Dashboard sections"><div><a href="#overview">Overview</a><a href="#positions">Positions</a><a href="#activity">Activity</a></div></nav>
    <section id="overview" className="console-body mx-auto max-w-7xl px-5 py-7">
      <div className="service-strip mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-end"><div><p className="page-eyebrow">ORDER PROCESSING</p><h2>Current processing run</h2><p className="run-meta">order_updates.csv&nbsp;&nbsp;•&nbsp;&nbsp;{stats.processing.totalRows.toLocaleString()} rows processed&nbsp;&nbsp;•&nbsp;&nbsp;{(stats.processing.elapsedMs / 1000).toFixed(1)} sec</p></div><div className="flex items-center gap-2"><span className={"rounded border px-2 py-1 text-xs font-bold tracking-wider " + (stats.processing.state === "running" ? "border-cyan-800 text-cyan-300" : stats.processing.state === "failed" ? "border-rose-800 text-rose-300" : "border-slate-700 text-slate-400")}>{processingLabel}</span><p className="text-xs text-slate-500">Current status</p></div></div>
      <div className="metric-strip grid grid-cols-2 gap-3 lg:grid-cols-6">{[["Processed", stats.processing.totalRows, "text-white"],["Accepted", stats.processing.accepted, "text-emerald-400"],["Rejected", stats.processing.rejected, "text-rose-400"],["Duplicates", stats.processing.duplicates, "text-amber-400"],["Failed", stats.processing.permanentlyFailed, "text-rose-400"],["Effective rate", stats.processing.elapsedMs > 0 ? effectiveRate.toFixed(1) + "/s" : "—", "text-white"]].map(([label,value,color]) => <article key={String(label)} className="rounded-lg border border-slate-800 bg-slate-900/70 p-4"><p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p><p className={"mt-2 text-2xl font-semibold tabular-nums " + color}>{value}</p></article>)}</div>
      <section className="pipeline-panel mt-5 rounded-lg border border-slate-800 bg-slate-900/70 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-sm font-semibold">Processing Pipeline</h2><p className="mt-1 text-xs text-slate-500">{stats.processing.totalRows.toLocaleString()}{stats.processing.expectedRows ? " / " + stats.processing.expectedRows.toLocaleString() : ""} rows · {(stats.processing.elapsedMs / 1000).toFixed(1)}s elapsed</p></div><div className="flex gap-4 text-xs"><span className="text-emerald-400">{stats.processing.delivered} delivered</span><span className="text-amber-400">{stats.processing.duplicates} duplicates</span><span className="text-rose-400">{stats.processing.permanentlyFailed} failed</span></div></div>
        <ol className="pipeline-stages" aria-label="Order processing pipeline"><li><b>✓</b><span>CSV Ingestion<small>{stats.processing.totalRows.toLocaleString()} rows</small></span></li><li><b>✓</b><span>Validation<small>{stats.processing.accepted.toLocaleString()} accepted · {stats.processing.rejected.toLocaleString()} rejected</small></span></li><li><b>✓</b><span>Event Delivery<small>{stats.processing.delivered.toLocaleString()} delivered</small></span></li><li><b>✓</b><span>Position Update<small>{stats.symbols.toLocaleString()} symbols</small></span></li></ol><div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-800"><div className="h-full rounded-full bg-cyan-500 transition-all duration-500" style={{ width: String(progress) + "%" }}></div></div>
        {stats.processing.duplicates > 0 && <p className="mt-3 rounded-md border border-amber-900/60 bg-amber-950/25 px-3 py-2 text-xs text-amber-300">Repeated event IDs were safely ignored. The existing positions were not double-counted.</p>}
      </section>
      <div className="main-content-grid">
      <section id="positions" className="positions-panel mt-5 overflow-hidden rounded-lg border border-slate-800 bg-slate-900/70">
        <div className="flex flex-col gap-3 border-b border-slate-800 p-4 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="font-semibold">Current Positions</h2><p className="mt-1 text-xs text-slate-500">{rows.length} of {stats.symbols} symbols</p></div><label className="relative"><span className="sr-only">Filter by symbol</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Filter symbol" className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-600 focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500 sm:w-56" /></label></div>
        {loading ? <div className="p-12 text-center text-sm text-slate-500">Connecting to Position Service…</div> : !online ? <div className="p-12 text-center"><p className="font-medium text-rose-300">Position Service is offline</p><p className="mt-2 text-sm text-slate-500">Start the system with npm run dev. This console will reconnect automatically.</p></div> : rows.length === 0 ? <div className="p-12 text-center text-sm text-slate-500">{stats.symbols === 0 ? "Waiting for order events…" : "No symbols match your filter."}</div> :
        <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm"><thead className="bg-slate-950/70 text-xs uppercase tracking-wider text-slate-500"><tr><th className="px-5 py-3"><button onClick={() => changeSort("symbol")} className="hover:text-slate-200">Symbol {sortKey === "symbol" ? descending ? "↓" : "↑" : ""}</button></th><th className="px-5 py-3 text-right"><button onClick={() => changeSort("position")} className="hover:text-slate-200">Net position {sortKey === "position" ? descending ? "↓" : "↑" : ""}</button></th><th className="px-5 py-3 text-right">Direction</th><th className="px-5 py-3">Magnitude</th></tr></thead><tbody>{rows.map(([symbol, position]) => { const side = direction(position); const percent = summary.exposure ? Math.abs(position) / Math.max(...values.map(Math.abs)) * 100 : 0; return <tr key={symbol} className="border-t border-slate-800/80 transition hover:bg-slate-800/35"><td className="px-5 py-3.5 font-semibold tracking-wide">{symbol}</td><td className="px-5 py-3.5 text-right font-mono font-medium tabular-nums">{position > 0 ? "+" : ""}{position.toLocaleString()}</td><td className={"px-5 py-3.5 text-right text-xs font-bold " + (side === "LONG" ? "text-emerald-400" : side === "SHORT" ? "text-rose-400" : "text-slate-400")}>{side}</td><td className="w-40 px-5 py-3.5"><div className="h-1.5 overflow-hidden rounded-full bg-slate-800"><div className={"h-full rounded-full " + (position > 0 ? "bg-emerald-500" : position < 0 ? "bg-rose-500" : "bg-slate-600")} style={{ width: String(percent) + "%" }}></div></div></td></tr>; })}</tbody></table></div>}
      </section>
      <section className="run-summary mt-5 rounded-lg border border-emerald-900/60 bg-emerald-950/15 p-4"><div className="flex items-center justify-between gap-3"><div><p className="section-label">RUN DETAILS</p><h2>Current run</h2></div><span className="text-xs text-slate-500">{effectiveRate.toFixed(1)} rows/sec</span></div>
        <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4 lg:grid-cols-7">{[["Position service", online ? "Healthy" : "Offline"], ["Order service", processingLabel.charAt(0) + processingLabel.slice(1).toLowerCase()], ["Processed", stats.processing.totalRows], ["Accepted", stats.processing.accepted], ["Rejected", stats.processing.rejected], ["Duplicates", stats.processing.duplicates], ["Failed", stats.processing.permanentlyFailed], ["Largest long", largestLong ? largestLong[0] + " +" + largestLong[1].toLocaleString() : "—"], ["Largest short", largestShort ? largestShort[0] + " " + largestShort[1].toLocaleString() : "—"]].map(([label, value]) => <div key={String(label)}><p className="text-xs uppercase tracking-wider text-slate-600">{label}</p><p className="mt-1 font-semibold text-slate-200">{value}</p></div>)}</div>
        <p className="mt-3 text-xs text-slate-500">{stats.symbols} symbols · {(stats.processing.elapsedMs / 1000).toFixed(1)} seconds elapsed</p>
      </section>
      </div>
      <section id="activity" className="events-panel mt-5 overflow-hidden rounded-lg border border-slate-800 bg-slate-900/70"><div className="flex items-center justify-between border-b border-slate-800 p-4"><div><h2 className="font-semibold">Recent Event Activity</h2><p className="mt-1 text-xs text-slate-500">Latest 100 receiver outcomes · newest first</p></div><span className="feed-indicator text-xs">● Live</span></div>
        {events.length === 0 ? <p className="p-10 text-center text-sm text-slate-500">Waiting for events…</p> : <div className="max-h-80 overflow-auto"><table className="w-full min-w-[720px] text-left text-xs"><thead className="sticky top-0 bg-slate-950 text-slate-500"><tr><th className="px-4 py-3">Time</th><th className="px-4 py-3">Event</th><th className="px-4 py-3">Symbol</th><th className="px-4 py-3">Type</th><th className="px-4 py-3 text-right">Qty</th><th className="px-4 py-3 text-right">Outcome</th></tr></thead><tbody>{events.map((event, index) => <tr key={event.timestamp + String(index)} className="border-t border-slate-800"><td className="px-4 py-2.5 text-slate-500">{new Date(event.timestamp).toLocaleTimeString()}</td><td className="px-4 py-2.5 font-mono">{event.event_id ?? "—"}</td><td className="px-4 py-2.5">{event.symbol ?? "—"}</td><td className={"px-4 py-2.5 font-bold " + (event.transaction_type === "BUY" ? "text-emerald-400" : "text-rose-400")}>{event.transaction_type ?? "—"}</td><td className="px-4 py-2.5 text-right font-mono">{event.quantity ?? "—"}</td><td className={"px-4 py-2.5 text-right font-bold " + (event.outcome === "accepted" ? "text-emerald-400" : event.outcome === "duplicate" ? "text-amber-400" : "text-rose-400")} title={event.reason}>{event.outcome.toUpperCase()}</td></tr>)}</tbody></table></div>}
      </section>
      <footer className="mt-5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600"><span>Indo Thai Securities • Order Operations Console</span><span>{updatedAt ? "Last synchronized " + updatedAt.toLocaleTimeString() : "Awaiting synchronization"}</span></footer>
    </section>
  </main>;
}
createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
