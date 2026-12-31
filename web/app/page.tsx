export const revalidate = 60;

const LEAGUES: Record<string, string> = {
  PL: "Premier League", PD: "La Liga", SA: "Serie A", BL1: "Bundesliga", FL1: "Ligue 1",
};
// Markets that beat a simple average in backtests.
const TESTED: Record<string, string[]> = {
  PL: ["result", "over35"], PD: ["result", "over15"], SA: ["result"], BL1: ["result"], FL1: ["result"],
};

type Teams = { home_team: string; away_team: string };
type Probs = { p_home: number; p_draw: number; p_away: number };
type Fixture = Teams & { id: number; kickoff_utc: string };
type Prediction = Probs & {
  match_id: number;
  kickoff_utc: string;
  low_data: boolean;
  p_over_1_5: number | null;
  p_over_2_5: number;
  p_over_3_5: number | null;
  p_btts: number;
  top_scores: { score: string; p: number }[] | null;
  matches: Teams & { status: string };
};
type Result = Teams & Probs & {
  match_id: number;
  kickoff_utc: string;
  home_goals: number;
  away_goals: number;
  top_pick_correct: boolean;
};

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

const when = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Kampala", weekday: "short", day: "numeric", month: "short",
    hour: "2-digit", minute: "2-digit",
  }).format(new Date(iso));
const short = (name: string) => name.replace(/^AFC | A?FC$| CF$/g, "");
const percent = (value: number) => `${Math.round(value * 100)}%`;
const card = "rounded-2xl border border-current/10 bg-current/[0.03] p-4";

function Outcomes({ p }: { p: Probs }) {
  const best = Math.max(p.p_home, p.p_draw, p.p_away);
  return (
    <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
      {([["Home", p.p_home], ["Draw", p.p_draw], ["Away", p.p_away]] as const).map(([label, value]) => (
        <div
          key={label}
          className={`rounded-xl py-2 ${value === best ? "bg-emerald-600 text-white" : "bg-current/5"}`}
        >
          <dt className="text-xs opacity-80">{label}</dt>
          <dd className="text-lg font-bold">{percent(value)}</dd>
        </div>
      ))}
    </dl>
  );
}

function Row({ label, value, tested }: { label: string; value: number; tested: boolean }) {
  return (
    <li className="flex items-center justify-between gap-2 py-1">
      <span>
        {label}{" "}
        <span className={`text-xs ${tested ? "text-emerald-600" : "opacity-50"}`}>
          {tested ? "Tested" : "Experimental"}
        </span>
      </span>
      <span>
        <b>{percent(value)}</b>{" "}
        <span className="text-xs opacity-60">fair odds {(1 / Math.max(value, 0.001)).toFixed(2)}</span>
      </span>
    </li>
  );
}

function Markets({ p, league }: { p: Prediction; league: string }) {
  const tested = (market: string) => TESTED[league].includes(market);
  const rows: [string, number | null, string][] = [
    ["Home or draw", p.p_home + p.p_draw, "result"],
    ["Home or away", p.p_home + p.p_away, "result"],
    ["Draw or away", p.p_draw + p.p_away, "result"],
    ["Over 1.5 goals", p.p_over_1_5, "over15"],
    ["Over 2.5 goals", p.p_over_2_5, "over25"],
    ["Over 3.5 goals", p.p_over_3_5, "over35"],
    ["Both teams score", p.p_btts, "btts"],
  ];
  return (
    <details className="mt-3 text-sm">
      <summary className="cursor-pointer font-semibold text-emerald-600">All markets</summary>
      <ul className="mt-2">
        {rows.map(([label, value, market]) =>
          value == null ? null : <Row key={label} label={label} value={value} tested={tested(market)} />,
        )}
        {p.top_scores?.map((s) => (
          <Row key={s.score} label={`Correct score ${s.score}`} value={s.p} tested={false} />
        ))}
      </ul>
    </details>
  );
}

export default async function Home({ searchParams }: { searchParams: Promise<{ league?: string }> }) {
  const asked = (await searchParams).league ?? "PL";
  const league = asked in LEAGUES ? asked : "PL";
  const now = Date.now();
  const iso = (hours: number) => new Date(now + hours * 3600000).toISOString();

  const [predictions, fixtures, results] = await Promise.all([
    read<Prediction>(
      `predictions?select=*,matches!inner(home_team,away_team,status,competition)` +
        `&matches.competition=eq.${league}&kickoff_utc=gt.${iso(-48)}&order=kickoff_utc`,
    ),
    read<Fixture>(
      `matches?select=id,kickoff_utc,home_team,away_team&competition=eq.${league}` +
        `&status=in.(SCHEDULED,TIMED)&kickoff_utc=gt.${iso(0)}&kickoff_utc=lt.${iso(24 * 7)}&order=kickoff_utc`,
    ),
    read<Result>(`prediction_scores?select=*&competition=eq.${league}&order=kickoff_utc.desc&limit=1000`),
  ]);

  const open = predictions.filter((p) => p.matches.status !== "FINISHED");
  const predicted = new Set(predictions.map((p) => p.match_id));
  const later = fixtures.filter((f) => !predicted.has(f.id));
  const hits = results.filter((r) => r.top_pick_correct).length;

  return (
    <main className="mx-auto max-w-xl px-4 py-6">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">
          Kapiira<span className="text-emerald-500">IQ</span>
        </h1>
        <a href="https://t.me/kapiiraiq" className="rounded-full bg-sky-600 px-4 py-2 text-sm font-semibold text-white">
          Join Telegram
        </a>
      </header>

      <nav className="mt-4 flex gap-2 overflow-x-auto pb-1">
        {Object.entries(LEAGUES).map(([code, name]) => (
          <a
            key={code}
            href={`/?league=${code}`}
            aria-current={code === league ? "page" : undefined}
            className={`shrink-0 rounded-full border border-current/15 px-3 py-2 text-sm font-semibold ${
              code === league ? "bg-emerald-600 text-white" : ""
            }`}
          >
            {name}
          </a>
        ))}
      </nav>

      <p className={`mt-4 ${card}`}>
        {results.length === 0
          ? "Track record starts after the first predicted matches finish."
          : `Most likely outcome happened in ${hits} of ${results.length} matches.`}
      </p>
      <p className="mt-2 text-xs opacity-60">
        Times are Kampala time. Experimental means not shown to beat a simple average. Fair odds are
        1 divided by our probability, not a price anyone offers.
      </p>

      <h2 className="mt-6 text-xl font-semibold">Predictions</h2>
      <div className="mt-3 space-y-3">
        {open.length === 0 && <p className="opacity-60">No open predictions right now.</p>}
        {open.map((p) => (
          <article key={p.match_id} className={card}>
            <p className="text-xs opacity-60">
              {when(p.kickoff_utc)}
              {new Date(p.kickoff_utc).getTime() < now && " - awaiting result"}
              {p.low_data && " - limited data"}
            </p>
            <h3 className="font-semibold">
              {short(p.matches.home_team)} v {short(p.matches.away_team)}
            </h3>
            <Outcomes p={p} />
            <Markets p={p} league={league} />
          </article>
        ))}
      </div>

      {later.length > 0 && (
        <>
          <h2 className="mt-6 text-xl font-semibold">Coming up</h2>
          <p className="text-xs opacity-60">Predictions are published within 2 days of kickoff.</p>
          <ul className={`mt-3 space-y-2 text-sm ${card}`}>
            {later.map((f) => (
              <li key={f.id}>
                <span className="opacity-60">{when(f.kickoff_utc)}</span>
                <br />
                {short(f.home_team)} v {short(f.away_team)}
              </li>
            ))}
          </ul>
        </>
      )}

      <h2 className="mt-6 text-xl font-semibold">Results</h2>
      <div className="mt-3 space-y-3">
        {results.length === 0 && <p className="opacity-60">No results yet.</p>}
        {results.slice(0, 20).map((r) => (
          <article key={r.match_id} className={card}>
            <p className="text-xs opacity-60">{when(r.kickoff_utc)}</p>
            <h3 className="font-semibold">
              {short(r.home_team)} {r.home_goals} - {r.away_goals} {short(r.away_team)}{" "}
              <span className={r.top_pick_correct ? "text-emerald-600" : "text-red-600"}>
                {r.top_pick_correct ? "Hit" : "Miss"}
              </span>
            </h3>
            <Outcomes p={r} />
          </article>
        ))}
      </div>

      <footer className="mt-8 text-center text-xs opacity-60">
        18+. Statistical estimates, not betting advice. No outcome is guaranteed.
      </footer>
    </main>
  );
}
