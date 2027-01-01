"use client";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useState } from "react";

type Mine = { over25: boolean | null; btts: boolean | null; home_score: number | null; away_score: number | null };
type Model = { p_over_2_5: number; p_btts: number; top_scores: { score: string }[] | null };

type Props = { db: SupabaseClient; matchId: number; home: string; away: string };

export default function Extras({ db, matchId, home, away }: Props) {
  const [mine, setMine] = useState<Mine>({ over25: null, btts: null, home_score: null, away_score: null });
  const [model, setModel] = useState<Model | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    db.from("picks").select("over25,btts,home_score,away_score").eq("match_id", matchId).maybeSingle()
      .then(({ data }) => data && setMine(data));
    db.from("predictions").select("p_over_2_5,p_btts,top_scores").eq("match_id", matchId).maybeSingle()
      .then(({ data }) => setModel(data));
  }, [db, matchId]);

  async function save(change: Partial<Mine>) {
    const { data, error } = await db.from("picks").update(change).eq("match_id", matchId).select("match_id");
    const failed = !!error || !data?.length;
    setError(failed ? "Not saved. The match may have started." : "");
    if (!failed) setMine((old) => ({ ...old, ...change }));
  }

  const lean = (p: number, yes: string, no: string) =>
    p >= 0.5 ? `${yes} ${Math.round(p * 100)}%` : `${no} ${Math.round((1 - p) * 100)}%`;

  const toggle = (field: "over25" | "btts", title: string, labels: string[], hint: string) => (
    <div>
      <p className="text-xs opacity-70">{title} (2 pts){hint && ` - model: ${hint}, experimental`}</p>
      <div className="mt-1 grid grid-cols-2 gap-2">
        {[true, false].map((value, i) => (
          <button key={labels[i]}
            onClick={() => save({ [field]: mine[field] === value ? null : value })}
            className={`rounded-xl py-1.5 text-sm font-semibold ${mine[field] === value ? "bg-emerald-600 text-white" : "bg-current/10"}`}>
            {labels[i]}
          </button>
        ))}
      </div>
    </div>
  );

  const score = (field: "home_score" | "away_score", label: string) => (
    <label className="text-xs">
      <span className="block truncate opacity-70">{label} goals</span>
      <select className="mt-1 w-full rounded-lg border border-current/20 bg-background p-2 text-sm"
        value={mine[field] ?? ""}
        onChange={(e) => save({ [field]: e.target.value === "" ? null : Number(e.target.value) })}>
        <option value="">-</option>
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => <option key={n} value={n}>{n}</option>)}
      </select>
    </label>
  );

  return (
    <div className="mt-3 space-y-2 border-t border-current/10 pt-3">
      {toggle("over25", "Total goals, line 2.5", ["Over 2.5", "Under 2.5"], model ? lean(model.p_over_2_5, "over", "under") : "")}
      {toggle("btts", "Both teams score", ["Yes", "No"], model ? lean(model.p_btts, "yes", "no") : "")}
      <div>
        <p className="text-xs opacity-70">
          Exact score (5 pts){model?.top_scores?.[0] && ` - model: ${model.top_scores[0].score}, experimental`}
        </p>
        <div className="mt-1 grid grid-cols-2 gap-2">
          {score("home_score", home)}
          {score("away_score", away)}
        </div>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
