"use client";
import { useEffect, useState } from "react";
import { db } from "@/lib/db";

const LEAGUES: Record<string, string> = {
  PL: "Premier League", CL: "Champions League", PD: "La Liga", SA: "Serie A",
  BL1: "Bundesliga", FL1: "Ligue 1",
};
// Markets that beat a simple average in backtests.
const TESTED: Record<string, string[]> = {
  PL: ["result", "over35"], CL: ["result"], PD: ["result", "over15"], SA: ["result"],
  BL1: ["result"], FL1: ["result"],
};
type Row = {
  match_id: number; kickoff_utc: string; p_home: number; p_draw: number; p_away: number;
  p_over_1_5: number | null; p_over_2_5: number; p_over_3_5: number | null; p_btts: number;
  matches: { competition: string; home_team: string; away_team: string };
};
type Pick = { id: number; label: string; market: string; value: number; tested: boolean; row: Row };

const MARKETS: [string, string, string, (r: Row) => number | null][] = [
  ["home", "Home win", "result", (r) => r.p_home],
  ["draw", "Draw", "result", (r) => r.p_draw],
  ["away", "Away win", "result", (r) => r.p_away],
  ["1x", "Home or draw", "result", (r) => r.p_home + r.p_draw],
  ["x2", "Draw or away", "result", (r) => r.p_draw + r.p_away],
  ["o15", "Over 1.5 goals", "over15", (r) => r.p_over_1_5],
  ["o25", "Over 2.5 goals", "over25", (r) => r.p_over_2_5],
  ["u35", "Under 3.5 goals", "over35", (r) => (r.p_over_3_5 == null ? null : 1 - r.p_over_3_5)],
  ["o35", "Over 3.5 goals", "over35", (r) => r.p_over_3_5],
  ["btts", "Both teams score", "btts", (r) => r.p_btts],
];

const percent = (v: number) => (v < 0.01 ? "<1%" : `${Math.round(v * 100)}%`);

export default function Tools() {
  const [rows, setRows] = useState<Row[]>([]);
  const [state, setState] = useState("Loading...");
  const [league, setLeague] = useState("");
  const [market, setMarket] = useState("home");
  const [min, setMin] = useState(0.5);
  const [testedOnly, setTestedOnly] = useState(true);
  const [slip, setSlip] = useState<Pick[]>([]);

  useEffect(() => {
    db.from("predictions").select("*,matches!inner(competition,home_team,away_team)")
      .gt("kickoff_utc", new Date().toISOString()).order("kickoff_utc")
      .then(({ data, error }) => {
        setRows((data ?? []) as unknown as Row[]);
        setState(error ? "Could not load predictions." : "");
      });
  }, []);

  const [, label, group, get] = MARKETS.find((m) => m[0] === market)!;
  const found: Pick[] = rows
    .filter((r) => !league || r.matches.competition === league)
    .map((row) => ({
      id: row.match_id, label, market, value: get(row) ?? -1, row,
      tested: TESTED[row.matches.competition]?.includes(group) ?? false,
    }))
    .filter((p) => p.value >= min && (!testedOnly || p.tested))
    .sort((a, b) => b.value - a.value);

  // One selection per match: outcomes of the same match are not independent.
  function toggle(pick: Pick) {
    const same = slip.find((s) => s.id === pick.id && s.market === pick.market);
    setSlip(same ? slip.filter((s) => s !== same) : [...slip.filter((s) => s.id !== pick.id), pick]);
  }

  const combined = slip.reduce((total, s) => total * s.value, 1);
  const name = (r: Row) => `${r.matches.home_team} v ${r.matches.away_team}`;
  const card = "rounded-2xl border border-current/10 bg-current/[0.03] p-4";
  const field = "w-full rounded-lg border border-current/20 bg-background p-2 text-sm";

  return (
    <main className="mx-auto max-w-xl space-y-3 px-4 py-5">
      <a href="/" className="text-sm font-semibold text-emerald-600">&larr; Back</a>
      <h1 className="text-2xl font-bold">Filters and calculator</h1>
      <div className="grid grid-cols-2 gap-2">
        <select className={field} value={league} onChange={(e) => setLeague(e.target.value)}>
          <option value="">All leagues</option>
          {Object.entries(LEAGUES).map(([c, n]) => <option key={c} value={c}>{n}</option>)}
        </select>
        <select className={field} value={market} onChange={(e) => setMarket(e.target.value)}>
          {MARKETS.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
        </select>
        <select className={field} value={min} onChange={(e) => setMin(Number(e.target.value))}>
          {[0, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8].map((v) => <option key={v} value={v}>At least {v * 100}%</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={testedOnly} onChange={(e) => setTestedOnly(e.target.checked)} />
          Tested markets only
        </label>
      </div>

      {slip.length > 0 && (
        <section className={`${card} border-emerald-600`}>
          <h2 className="font-semibold">Chance that all {slip.length} happen: {percent(combined)}</h2>
          <p className="text-sm opacity-70">
            Fair odds {(1 / combined).toFixed(2)}. Each added match lowers the chance. Assumes matches are independent.
          </p>
          {slip.map((s) => (
            <p key={s.id} className="mt-1 flex justify-between gap-2 text-sm">
              <span>{name(s.row)}: {s.label} ({percent(s.value)}){!s.tested && " - experimental"}</span>
              <button className="underline" onClick={() => toggle(s)}>Remove</button>
            </p>
          ))}
        </section>
      )}

      {(state || found.length === 0) && (
        <p className={card}>{state || "No matches fit. Lower the percentage or untick Tested only."}</p>
      )}
      {found.map((p) => {
        const added = slip.some((s) => s.id === p.id && s.market === p.market);
        return (
          <div key={p.id} className={`${card} flex items-center justify-between gap-3`}>
            <a href={`/match/${p.id}`}>
              <p className="text-sm font-semibold">{name(p.row)}</p>
              <p className="text-xs opacity-60">
                {LEAGUES[p.row.matches.competition]} - {p.tested ? "Tested" : "Experimental"}
              </p>
            </a>
            <button onClick={() => toggle(p)}
              className={`shrink-0 rounded-xl px-3 py-2 text-sm font-bold ${added ? "bg-emerald-600 text-white" : "bg-current/10"}`}>
              {percent(p.value)} {added ? "Added" : "+"}
            </button>
          </div>
        );
      })}
      <p className="text-xs opacity-60">18+. Statistical estimates, not betting advice. No outcome is guaranteed.</p>
    </main>
  );
}
