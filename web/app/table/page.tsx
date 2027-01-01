import type { Metadata } from "next";

type Match = {
  home_team_id: number; away_team_id: number; home_team: string; away_team: string;
  home_goals: number; away_goals: number;
};

const LEAGUES: Record<string, string> = {
  PL: "Premier League", CL: "Champions League", PD: "La Liga", SA: "Serie A", BL1: "Bundesliga", FL1: "Ligue 1",
};
const short = (name: string) => name.replace(/^AFC | A?FC$| CF$/g, "");

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ league?: string }> }): Promise<Metadata> {
  const name = LEAGUES[(await searchParams).league ?? "PL"] ?? LEAGUES.PL;
  return { title: `${name} table and season forecast`, description: `${name} league table with an experimental season forecast.` };
}

export default async function TablePage({ searchParams }: { searchParams: Promise<{ league?: string }> }) {
  const asked = (await searchParams).league ?? "PL";
  const league = asked in LEAGUES ? asked : "PL";
  const response = await fetch(
    `${process.env.SUPABASE_URL}/rest/v1/matches?select=*&competition=eq.${league}&status=eq.FINISHED${league === "CL" ? "&kickoff_utc=lt.2027-02-01" : ""}`,
    { headers: { apikey: process.env.SUPABASE_PUBLISHABLE_KEY ?? "" }, next: { revalidate: 300 } },
  );
  if (!response.ok) throw new Error(`Supabase request failed: HTTP ${response.status}`);
  const matches: Match[] = await response.json();

  const extra = await fetch(
    `${process.env.SUPABASE_URL}/rest/v1/season_forecasts?select=*&competition=eq.${league}&order=expected_points.desc`,
    { headers: { apikey: process.env.SUPABASE_PUBLISHABLE_KEY ?? "" }, next: { revalidate: 300 } },
  );
  const forecast: { team: string; expected_points: number; title: number; top4: number; relegation: number }[] =
    extra.ok ? await extra.json() : [];

  const rows = new Map<number, { name: string; p: number; w: number; d: number; l: number; gf: number; ga: number }>();
  for (const m of matches) {
    for (const [id, name, own, other] of [
      [m.home_team_id, m.home_team, m.home_goals, m.away_goals],
      [m.away_team_id, m.away_team, m.away_goals, m.home_goals],
    ] as const) {
      const row = rows.get(id) ?? { name, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0 };
      row.p += 1;
      row.w += own > other ? 1 : 0;
      row.d += own === other ? 1 : 0;
      row.l += own < other ? 1 : 0;
      row.gf += own;
      row.ga += other;
      rows.set(id, row);
    }
  }
  const table = [...rows.values()]
    .map((r) => ({ ...r, gd: r.gf - r.ga, pts: 3 * r.w + r.d }))
    .sort((x, y) => y.pts - x.pts || y.gd - x.gd || y.gf - x.gf);

  return (
    <main className="mx-auto max-w-xl px-4 py-5">
      <a href={`/?league=${league}`} className="text-sm font-semibold text-emerald-600">&larr; Back</a>
      <h1 className="text-2xl font-bold">{LEAGUES[league]}</h1>
      <table className="mt-3 w-full text-sm tabular-nums">
        <thead className="opacity-60">
          <tr className="text-right">
            <th className="py-2 text-left">#</th>
            <th className="text-left">Team</th>
            {["P", "W", "D", "L", "GD", "Pts"].map((h) => <th key={h} className="pl-2">{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {table.map((r, i) => (
            <tr key={r.name} className="border-t border-current/10 text-right">
              <td className={`py-2 text-left ${league !== "CL" ? "opacity-60" : i < 8 ? "font-bold text-emerald-600" : i < 24 ? "font-bold text-amber-600" : "text-red-600"}`}>{i + 1}</td>
              <td className="text-left font-medium">{short(r.name)}</td>
              <td className="pl-2">{r.p}</td>
              <td className="pl-2">{r.w}</td>
              <td className="pl-2">{r.d}</td>
              <td className="pl-2">{r.l}</td>
              <td className="pl-2">{r.gd > 0 ? `+${r.gd}` : r.gd}</td>
              <td className="pl-2 font-bold">{r.pts}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {forecast.length > 0 && (<><h2 className="mt-6 text-lg font-semibold">Season forecast <span className="text-xs opacity-60">Experimental</span></h2>
      <table className="mt-2 w-full text-sm tabular-nums">
        <thead className="opacity-60">
          <tr className="text-right">
            {["Team", "Pts", "Title", "Top 4", "Down"].map((h) => <th key={h} className="pl-2 first:text-left">{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {forecast.map((f) => (
            <tr key={f.team} className="border-t border-current/10 text-right">
              <td className="py-2 text-left font-medium">{short(f.team)}</td>
              <td className="pl-2">{Math.round(f.expected_points)}</td>
              {[f.title, f.top4, f.relegation].map((v, i) => (
                <td key={i} className="pl-2">{v > 0 && v < 0.01 ? "<1%" : `${Math.round(v * 100)}%`}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs opacity-60">
        From 10,000 simulations of the remaining matches, holding team strength fixed. Pts is the
        average final total. Down means automatic relegation places. Not yet tested on past seasons.
      </p>

      </>)}
      {league === "CL" && (
        <p className="mt-3 text-xs">
          <span className="text-emerald-600">1-8: last 16</span> &middot;{" "}
          <span className="text-amber-600">9-24: play-offs</span> &middot;{" "}
          <span className="text-red-600">25-36: out</span>
        </p>
      )}
      <p className="mt-3 text-xs opacity-60">
        Ordered by points, goal difference, then goals scored. Official tables may differ where a
        league uses other tie-breaks or has deducted points.
      </p>
    </main>
  );
}


