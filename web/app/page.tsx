export const revalidate = 60;

type Fixture = { id: number; kickoff_utc: string; home_team: string; away_team: string };
type Prediction = {
  match_id: number;
  kickoff_utc: string;
  p_home: number;
  p_draw: number;
  p_away: number;
  low_data: boolean;
  matches: { home_team: string; away_team: string; status: string };
};
type Result = {
  match_id: number;
  kickoff_utc: string;
  home_team: string;
  away_team: string;
  home_goals: number;
  away_goals: number;
  p_home: number;
  p_draw: number;
  p_away: number;
  top_pick_correct: boolean;
};
type Totals = { model_version: string; matches: number; top_picks_correct: number };

async function read<T>(query: string): Promise<T[]> {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("SUPABASE_URL or SUPABASE_PUBLISHABLE_KEY is not set.");
  if (key.startsWith("sb_secret_")) throw new Error("Use the publishable key, not the secret key.");
  const response = await fetch(`${url}/rest/v1/${query}`, {
    headers: { apikey: key },
    next: { revalidate },
  });
  if (!response.ok) throw new Error(`Supabase request failed: HTTP ${response.status}`);
  return response.json();
}

const kickoff = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Africa/Kampala",
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

const when = (iso: string) => kickoff.format(new Date(iso));
const percent = (value: number) => `${Math.round(value * 100)}%`;
const card = "rounded-xl border border-current/15 p-4";

function topPick(r: Result) {
  const best = Math.max(r.p_home, r.p_draw, r.p_away);
  const label = best === r.p_home ? "Home win" : best === r.p_away ? "Away win" : "Draw";
  return `${label} (${percent(best)})`;
}

export default async function Home() {
  const now = Date.now();
  const iso = (hours: number) => new Date(now + hours * 3600000).toISOString();

  const [predictions, fixtures, results, totals] = await Promise.all([
    read<Prediction>(
      `predictions?select=*,matches(home_team,away_team,status)&kickoff_utc=gt.${iso(-48)}&order=kickoff_utc`,
    ),
    read<Fixture>(
      `matches?select=id,kickoff_utc,home_team,away_team&status=in.(SCHEDULED,TIMED)` +
        `&kickoff_utc=gt.${iso(0)}&kickoff_utc=lt.${iso(24 * 7)}&order=kickoff_utc`,
    ),
    read<Result>("prediction_scores?select=*&order=kickoff_utc.desc&limit=30"),
    read<Totals>("track_record?select=*"),
  ]);

  const open = predictions.filter((p) => p.matches.status !== "FINISHED");
  const predicted = new Set(predictions.map((p) => p.match_id));
  const later = fixtures.filter((f) => !predicted.has(f.id));
  const played = totals.reduce((sum, t) => sum + t.matches, 0);
  const hits = totals.reduce((sum, t) => sum + t.top_picks_correct, 0);

  return (
    <main className="mx-auto max-w-xl px-4 py-8">
      <h1 className="text-3xl font-bold">KapiiraIQ</h1>
      <p className="mt-1 opacity-70">Premier League probabilities. Times are Kampala time.</p>

      <section className={`mt-6 ${card}`}>
        <h2 className="font-semibold">Track record</h2>
        {played === 0 ? (
          <p className="mt-1 text-sm opacity-70">No finished predictions yet.</p>
        ) : (
          <>
            <p className="mt-1 text-3xl font-bold">
              {hits} of {played}
            </p>
            <p className="text-sm opacity-70">
              matches where the most likely outcome happened. A small sample says little.
            </p>
          </>
        )}
      </section>

      <h2 className="mt-8 text-xl font-semibold">Predictions</h2>
      <section className="mt-3 space-y-3">
        {open.length === 0 && <p className="opacity-70">No open predictions right now.</p>}
        {open.map((p) => (
          <article key={p.match_id} className={card}>
            <p className="text-sm opacity-70">
              {when(p.kickoff_utc)}
              {new Date(p.kickoff_utc).getTime() < now && " - awaiting result"}
            </p>
            <h3 className="font-semibold">
              {p.matches.home_team} v {p.matches.away_team}
            </h3>
            <p className="mt-2 text-lg">
              Home <b>{percent(p.p_home)}</b> &middot; Draw <b>{percent(p.p_draw)}</b> &middot; Away{" "}
              <b>{percent(p.p_away)}</b>
            </p>
            {p.low_data && <p className="mt-1 text-xs opacity-70">Limited data for this match.</p>}
          </article>
        ))}
      </section>

      {later.length > 0 && (
        <>
          <h2 className="mt-8 text-xl font-semibold">Coming up</h2>
          <p className="text-sm opacity-70">Predictions are published within 2 days of kickoff.</p>
          <ul className="mt-3 space-y-2">
            {later.map((f) => (
              <li key={f.id} className={card}>
                <p className="text-sm opacity-70">{when(f.kickoff_utc)}</p>
                <p>
                  {f.home_team} v {f.away_team}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}

      <h2 className="mt-8 text-xl font-semibold">Results</h2>
      <section className="mt-3 space-y-3">
        {results.length === 0 && <p className="opacity-70">No results yet.</p>}
        {results.map((r) => (
          <article key={r.match_id} className={card}>
            <p className="text-sm opacity-70">{when(r.kickoff_utc)}</p>
            <h3 className="font-semibold">
              {r.home_team} {r.home_goals} - {r.away_goals} {r.away_team}
            </h3>
            <p className="mt-1 text-sm">
              Most likely: {topPick(r)}{" "}
              <span className={r.top_pick_correct ? "text-emerald-600" : "text-red-600"}>
                {r.top_pick_correct ? "Hit" : "Miss"}
              </span>
            </p>
          </article>
        ))}
      </section>

      <footer className="mt-8 text-sm opacity-70">
        18+. Statistical estimates, not betting advice. No outcome is guaranteed.
      </footer>
    </main>
  );
}
