"use client";
import { useEffect, useState } from "react";
import { db } from "@/lib/db";

type Prediction = { p_home: number; p_draw: number; p_away: number };
type Pick = {
  pick: "H" | "D" | "A"; over25: boolean | null; btts: boolean | null;
  home_score: number | null; away_score: number | null;
  matches: {
    home_team: string; away_team: string; home_goals: number; away_goals: number;
    predictions: Prediction | Prediction[] | null;
  };
};

export default function Recap() {
  const [picks, setPicks] = useState<Pick[] | null>(null);

  useEffect(() => {
    const since = new Date(Date.now() - 7 * 86400000).toISOString();
    db.from("picks")
      .select("pick,over25,btts,home_score,away_score,matches!inner(home_team,away_team,home_goals,away_goals,status,kickoff_utc,predictions(p_home,p_draw,p_away))")
      .eq("matches.status", "FINISHED").gte("matches.kickoff_utc", since)
      .then(({ data, error }) => !error && setPicks(data as unknown as Pick[]));
  }, []);

  if (!picks) return null;

  const scored = picks.map((p) => {
    const m = p.matches;
    const model = Array.isArray(m.predictions) ? m.predictions[0] : m.predictions;
    const result = m.home_goals > m.away_goals ? "H" : m.home_goals === m.away_goals ? "D" : "A";
    const right = p.pick === result;
    let points = right ? 3 : 0;
    if (p.over25 !== null && p.over25 === m.home_goals + m.away_goals > 2) points += 2;
    if (p.btts !== null && p.btts === (m.home_goals > 0 && m.away_goals > 0)) points += 2;
    if (p.home_score === m.home_goals && p.away_score === m.away_goals) points += 5;
    const chance = model ? { H: model.p_home, D: model.p_draw, A: model.p_away }[p.pick] : 0;
    const side = p.pick === "H" ? m.home_team : p.pick === "A" ? m.away_team : "a draw";
    const text = `${m.home_team} ${m.home_goals}-${m.away_goals} ${m.away_team}: you picked ${side} (model gave it ${Math.round(chance * 100)}%)`;
    return { right, points, chance, text };
  });
  // Best call: correct and least expected. Worst miss: wrong and most expected.
  const best = scored.filter((s) => s.right).sort((a, b) => a.chance - b.chance)[0];
  const worst = scored.filter((s) => !s.right).sort((a, b) => b.chance - a.chance)[0];

  return (
    <section className="rounded-2xl border border-current/10 p-4 text-sm">
      <h2 className="font-semibold">Your last 7 days</h2>
      {scored.length === 0 ? (
        <p className="opacity-60">No finished picks yet. Make some in Beat the Model.</p>
      ) : (
        <>
          <p>
            {scored.reduce((sum, s) => sum + s.points, 0)} points, {scored.filter((s) => s.right).length} of{" "}
            {scored.length} results right.
          </p>
          {best && <p className="mt-2"><b>Best call.</b> {best.text}</p>}
          {worst && <p className="mt-2"><b>Worst miss.</b> {worst.text}</p>}
        </>
      )}
    </section>
  );
}
