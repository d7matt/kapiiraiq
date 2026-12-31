export const revalidate = 60;

type Teams = { home_team: string; away_team: string };
type Probs = { p_home: number; p_draw: number; p_away: number };
type Fixture = Teams & { id: number; kickoff_utc: string };
type Prediction = Probs & Goals & {
  match_id: number;
  kickoff_utc: string;
  low_data: boolean;
  matches: Teams & { status: string };
};
type Result = Teams &
  Probs & {
    match_id: number;
    kickoff_utc: string;
    home_goals: number;
    away_goals: number;
    top_pick_correct: boolean;
  };
type Totals = { matches: number; top_picks_correct: number };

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

const zone = "Africa/Kampala";
const dayFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: zone, weekday: "long", day: "numeric", month: "long",
});
const timeFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: zone, hour: "2-digit", minute: "2-digit",
});

const day = (iso: string) => dayFormat.format(new Date(iso));
const time = (iso: string) => timeFormat.format(new Date(iso));
const short = (name: string) => name.replace(/^AFC | A?FC$/g, "");
const percent = (value: number) => `${Math.round(value * 100)}%`;
const card = "rounded-2xl border border-current/10 bg-current/[0.03] p-4";

type Goals = {
  home_expected_goals: number;
  away_expected_goals: number;
  p_over_2_5: number;
  p_btts: number;
};

// Total goals follow a Poisson distribution above 3.5: the low-score correction cancels out there.
function over35(g: Goals) {
  const mean = g.home_expected_goals + g.away_expected_goals;
  return 1 - Math.exp(-mean) * (1 + mean + mean ** 2 / 2 + mean ** 3 / 6);
}

const side = (p: number, yes: string, no: string) =>
  p >= 0.5 ? `${yes} (${percent(p)})` : `${no} (${percent(1 - p)})`;

function Calls({ p, home, away }: { p: Probs & Goals; home: string; away: string }) {
  const best = Math.max(p.p_home, p.p_draw, p.p_away);
  const winner = best === p.p_home ? `${home} win` : best === p.p_away ? `${away} win` : "Draw";
  return (
    <div className="mt-3 border-t border-current/10 pt-3 text-sm">
      <p className="text-base font-bold">
        {best >= 0.5 ? "Prediction" : "Slight lean"}: {winner} ({percent(best)})
      </p>
      <p className="mt-1">{side(p.p_over_2_5, "Over 2.5 goals", "Under 2.5 goals")}</p>
      <p>{side(over35(p), "Over 3.5 goals", "Under 3.5 goals")}</p>
      <p>{side(p.p_btts, "Both teams score: yes", "Both teams score: no")}</p>
      <p className="opacity-60">
        Expected goals {p.home_expected_goals.toFixed(1)} - {p.away_expected_goals.toFixed(1)}
      </p>
    </div>
  );
}

function GoalChecks({ g, home, away }: { g: Goals; home: number; away: number }) {
  const checks = [
    [side(g.p_over_2_5, "Over 2.5", "Under 2.5"), g.p_over_2_5 >= 0.5 === home + away > 2],
    [side(over35(g), "Over 3.5", "Under 3.5"), over35(g) >= 0.5 === home + away > 3],
    [side(g.p_btts, "Both score", "Not both score"), g.p_btts >= 0.5 === (home > 0 && away > 0)],
  ] as const;
  return (
    <ul className="mt-2 text-sm">
      {checks.map(([label, hit]) => (
        <li key={label} className="flex justify-between">
          <span>{label}</span>
          <b className={hit ? "text-emerald-600" : "text-red-600"}>{hit ? "Hit" : "Miss"}</b>
        </li>
      ))}
    </ul>
  );
}

function byDay<T extends { kickoff_utc: string }>(items: T[]): [string, T[]][] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = day(item.kickoff_utc);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return [...groups];
}

function DayTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-2 mt-6 text-sm font-semibold uppercase tracking-wide opacity-60">{children}</h2>;
}

function Bar({ p_home, p_draw, p_away }: Probs) {
  const best = Math.max(p_home, p_draw, p_away);
  const parts = [
    ["Home", p_home],
    ["Draw", p_draw],
    ["Away", p_away],
  ] as const;
  return (
    <div className="mt-3">
      <div className="flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
        {parts.map(([label, value]) => (
          <div
            key={label}
            className={value === best ? "bg-emerald-500" : "bg-current/20"}
            style={{ width: percent(value) }}
          />
        ))}
      </div>
      <dl className="mt-2 grid grid-cols-3 text-center">
        {parts.map(([label, value]) => (
          <div key={label} className={value === best ? "text-emerald-600" : ""}>
            <dt className="text-xs opacity-70">{label}</dt>
            <dd className="text-lg font-bold">{percent(value)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

const tab =
  "cursor-pointer rounded-full py-2 text-center text-sm font-semibold border border-current/15";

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

  const past = results.length
    ? await read<Goals & { match_id: number }>(
        `predictions?select=*&match_id=in.(${results.map((r) => r.match_id).join(",")})`,
      )
    : [];
  const goals = new Map(past.map((g) => [g.match_id, g]));

  const open = predictions.filter((p) => p.matches.status !== "FINISHED");
  const predicted = new Set(predictions.map((p) => p.match_id));
  const later = fixtures.filter((f) => !predicted.has(f.id));
  const played = totals.reduce((sum, t) => sum + t.matches, 0);
  const hits = totals.reduce((sum, t) => sum + t.top_picks_correct, 0);

  return (
    <main className="mx-auto max-w-xl px-4 py-6">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">
            Kapiira<span className="text-emerald-500">IQ</span>
          </h1>
          <p className="text-sm opacity-60">Premier League, Kampala time</p>
        </div>
        <a
          href="https://t.me/kapiiraiq"
          className="rounded-full bg-sky-600 px-4 py-2 text-sm font-semibold text-white"
        >
          Join Telegram
        </a>
      </header>

      <section className={`mt-5 ${card}`}>
        <p className="text-sm opacity-60">Track record</p>
        {played === 0 ? (
          <p className="mt-1">No finished predictions yet.</p>
        ) : (
          <>
            <p className="mt-1 text-3xl font-bold">
              {hits} of {played}
            </p>
            <p className="text-sm opacity-60">
              times the most likely outcome happened. A small sample says little.
            </p>
          </>
        )}
      </section>

      <div className="mt-5 grid grid-cols-2 gap-2">
        <input type="radio" name="tab" id="tab-next" defaultChecked className="peer/next sr-only" />
        <input type="radio" name="tab" id="tab-results" className="peer/results sr-only" />
        <label
          htmlFor="tab-next"
          className={`${tab} peer-checked/next:bg-emerald-600 peer-checked/next:text-white peer-focus-visible/next:ring-2`}
        >
          Predictions
        </label>
        <label
          htmlFor="tab-results"
          className={`${tab} peer-checked/results:bg-emerald-600 peer-checked/results:text-white peer-focus-visible/results:ring-2`}
        >
          Results
        </label>

        <div className="col-span-2 hidden peer-checked/next:block">
          {open.length === 0 && <p className="mt-6 opacity-60">No open predictions right now.</p>}
          {byDay(open).map(([title, items]) => (
            <section key={title}>
              <DayTitle>{title}</DayTitle>
              <div className="space-y-3">
                {items.map((p) => (
                  <article key={p.match_id} className={card}>
                    <p className="text-xs opacity-60">
                      {time(p.kickoff_utc)}
                      {new Date(p.kickoff_utc).getTime() < now && " - awaiting result"}
                      {p.low_data && " - limited data"}
                    </p>
                    <h3 className="font-semibold">
                      {short(p.matches.home_team)} v {short(p.matches.away_team)}
                    </h3>
                    <Bar p_home={p.p_home} p_draw={p.p_draw} p_away={p.p_away} />
                    <Calls p={p} home={short(p.matches.home_team)} away={short(p.matches.away_team)} />
                  </article>
                ))}
              </div>
            </section>
          ))}

          {later.length > 0 && (
            <p className="mt-8 text-sm opacity-60">
              Coming up. Predictions are published within 2 days of kickoff.
            </p>
          )}
          {byDay(later).map(([title, items]) => (
            <section key={title}>
              <DayTitle>{title}</DayTitle>
              <ul className={`${card} space-y-2 text-sm`}>
                {items.map((f) => (
                  <li key={f.id} className="flex gap-3">
                    <span className="opacity-60">{time(f.kickoff_utc)}</span>
                    <span>
                      {short(f.home_team)} v {short(f.away_team)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <div className="col-span-2 hidden peer-checked/results:block">
          {results.length === 0 && <p className="mt-6 opacity-60">No results yet.</p>}
          {byDay(results).map(([title, items]) => (
            <section key={title}>
              <DayTitle>{title}</DayTitle>
              <div className="space-y-3">
                {items.map((r) => (
                  <article key={r.match_id} className={card}>
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="font-semibold">
                        {short(r.home_team)} {r.home_goals} - {r.away_goals} {short(r.away_team)}
                      </h3>
                      <span
                        className={`rounded-full px-2 py-1 text-xs font-bold text-white ${
                          r.top_pick_correct ? "bg-emerald-600" : "bg-red-600"
                        }`}
                      >
                        {r.top_pick_correct ? "Hit" : "Miss"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs opacity-60">Predicted before kickoff:</p>
                    <Bar p_home={r.p_home} p_draw={r.p_draw} p_away={r.p_away} />
                    {goals.has(r.match_id) && (
                      <GoalChecks g={goals.get(r.match_id)!} home={r.home_goals} away={r.away_goals} />
                    )}
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>

      <footer className="mt-8 text-center text-xs opacity-60">
        18+. Statistical estimates, not betting advice. No outcome is guaranteed.
      </footer>
    </main>
  );
}
