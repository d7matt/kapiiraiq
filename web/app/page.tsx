export const revalidate = 300;

type Prediction = {
  match_id: number;
  kickoff_utc: string;
  p_home: number;
  p_draw: number;
  p_away: number;
  low_data: boolean;
  matches: { home_team: string; away_team: string };
};

type Record_ = { model_version: string; matches: number; top_picks_correct: number };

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

const percent = (value: number) => `${Math.round(value * 100)}%`;

export default async function Home() {
  // Keep matches in the list for three hours after kickoff.
  const since = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString();
  const [predictions, record] = await Promise.all([
    read<Prediction>(
      `predictions?select=*,matches(home_team,away_team)&kickoff_utc=gt.${since}&order=kickoff_utc`,
    ),
    read<Record_>("track_record?select=*"),
  ]);

  return (
    <main className="mx-auto max-w-xl px-4 py-8">
      <h1 className="text-3xl font-bold">KapiiraIQ</h1>
      <p className="mt-1 opacity-70">Premier League probabilities. Times are Kampala time.</p>

      <section className="mt-6 rounded-xl border border-current/15 p-4">
        <h2 className="font-semibold">Track record</h2>
        {record.length === 0 ? (
          <p className="mt-1 text-sm opacity-70">No finished predictions yet.</p>
        ) : (
          record.map((row) => (
            <p key={row.model_version} className="mt-1 text-sm">
              Most likely outcome happened in {row.top_picks_correct} of {row.matches} matches.
            </p>
          ))
        )}
      </section>

      <section className="mt-6 space-y-3">
        {predictions.length === 0 && <p>No upcoming predictions yet. Check back later.</p>}
        {predictions.map((p) => (
          <article key={p.match_id} className="rounded-xl border border-current/15 p-4">
            <p className="text-sm opacity-70">{kickoff.format(new Date(p.kickoff_utc))}</p>
            <h3 className="font-semibold">
              {p.matches.home_team} v {p.matches.away_team}
            </h3>
            <dl className="mt-3 grid grid-cols-3 text-center">
              {[
                ["Home", p.p_home],
                ["Draw", p.p_draw],
                ["Away", p.p_away],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs opacity-70">{label}</dt>
                  <dd className="text-xl font-bold">{percent(value as number)}</dd>
                </div>
              ))}
            </dl>
            {p.low_data && <p className="mt-2 text-xs opacity-70">Limited data for this match.</p>}
          </article>
        ))}
      </section>

      <footer className="mt-8 text-sm opacity-70">
        18+. Statistical estimates, not betting advice. No outcome is guaranteed.
      </footer>
    </main>
  );
}
