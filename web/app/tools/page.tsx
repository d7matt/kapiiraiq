"use client";
import { short } from "@/lib/names";
import { useEffect, useState } from "react";
import { db } from "@/lib/db";

const LEAGUES: Record<string, string> = {
  PL: "Premier League", CL: "Champions League", PD: "La Liga", SA: "Serie A",
  BL1: "Bundesliga", FL1: "Ligue 1",
};
// Markets that beat a simple average in backtests.
const TESTED: Record<string, string[]> = {
  PL: ["result"], CL: ["result"], PD: ["result", "over15"], SA: ["result"],
  BL1: ["result"], FL1: ["result"],
};
type Row = {
  match_id: number; kickoff_utc: string; p_home: number; p_draw: number; p_away: number;
  p_over_1_5: number | null; p_over_2_5: number; p_btts: number;
  matches: { competition: string; home_team: string; away_team: string };
};
type Found = { id: number; value: number; tested: boolean; row: Row };

const MARKETS: [string, string, string, (r: Row) => number | null][] = [
  ["home", "Home win", "result", (r) => r.p_home],
  ["draw", "Draw", "result", (r) => r.p_draw],
  ["away", "Away win", "result", (r) => r.p_away],
  ["1x", "Home or draw", "result", (r) => r.p_home + r.p_draw],
  ["x2", "Draw or away", "result", (r) => r.p_draw + r.p_away],
  ["o15", "Over 1.5 goals", "over15", (r) => r.p_over_1_5],
  ["o25", "Over 2.5 goals", "over25", (r) => r.p_over_2_5],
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

  useEffect(() => {
    db.from("predictions").select("*,matches!inner(competition,home_team,away_team)")
      .gt("kickoff_utc", new Date().toISOString()).order("kickoff_utc")
      .then(({ data, error }) => {
        setRows((data ?? []) as unknown as Row[]);
        setState(error ? "Could not load predictions." : "");
      });
  }, []);

  const [, , group, get] = MARKETS.find((m) => m[0] === market)!;
  const found: Found[] = rows
    .filter((r) => !league || r.matches.competition === league)
    .map((row) => ({
      id: row.match_id, value: get(row) ?? -1, row,
      tested: TESTED[row.matches.competition]?.includes(group) ?? false,
    }))
    .filter((p) => p.value >= min && (!testedOnly || p.tested))
    .sort((a, b) => b.value - a.value);

  const name = (r: Row) => `${short(r.matches.home_team)} v ${short(r.matches.away_team)}`;
  const card = "rounded-2xl border border-current/10 bg-current/[0.03] p-4";
  const field = "w-full rounded-lg border border-current/20 bg-background p-2 text-sm";

  return (
    <main className="mx-auto max-w-xl space-y-3 px-4 py-5">
      <a href="/" className="text-sm font-semibold text-emerald-600">&larr; Back</a>
      <h1 className="text-2xl font-bold">Match filters</h1>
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

      {(state || found.length === 0) && (
        <p className={card}>{state || "No matches fit. Lower the percentage or untick Tested only."}</p>
      )}
      {found.map((p) => (
        <a key={p.id} href={`/match/${p.id}`} className={`${card} flex items-center justify-between gap-3`}>
          <div>
            <p className="text-sm font-semibold">{name(p.row)}</p>
            <p className="text-xs opacity-60">
              {LEAGUES[p.row.matches.competition]} - {p.tested ? "Tested" : "Experimental"}
            </p>
          </div>
          <b className="shrink-0 text-sm">{percent(p.value)}</b>
        </a>
      ))}
      <p className="text-xs opacity-60">18+. Statistical estimates, not betting advice. No outcome is guaranteed.</p>
    </main>
  );
}
