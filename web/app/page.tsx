import { short } from "@/lib/names";
import type { Metadata } from "next";
import DateStrip from "./DateStrip";
import { T, LangToggle } from "./i18n";
import AccountButton from "./AccountButton";
export const revalidate = 60;

const LEAGUES: Record<string, string> = {
  PL: "Premier League", CL: "Champions League", PD: "La Liga", SA: "Serie A", BL1: "Bundesliga", FL1: "Ligue 1",
};
// Markets that beat a simple average in backtests.
const TESTED: Record<string, string[]> = {
  PL: ["result"], CL: ["result"], PD: ["result", "over15"], SA: ["result"], BL1: ["result"], FL1: ["result"],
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
          <dt className="text-xs opacity-80"><T k={label} /></dt>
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
    ["Both teams score", p.p_btts, "btts"],
  ];
  return (
    <details className="mt-3 text-sm">
      <summary className="cursor-pointer font-semibold text-emerald-600"><T k="All markets" /></summary>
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

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ league?: string }> }): Promise<Metadata> {
  const name = LEAGUES[(await searchParams).league ?? ""];
  return name
    ? { title: `${name} predictions`, description: `${name} win, draw and away probabilities with a public track record.` }
    : {};
}

export default async function Home({ searchParams }: { searchParams: Promise<{ league?: string; view?: string }> }) {
  const params = await searchParams;
  const asked = params.league ?? "PL";
  const view = params.view === "fixtures" || params.view === "results" ? params.view : "picks";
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

  const days = new Map<string, Fixture[]>();
  for (const f of later) {
    const day = when(f.kickoff_utc).replace(/,? \d\d:\d\d$/, "");
    days.set(day, [...(days.get(day) ?? []), f]);
  }
  const tabs = [["picks", <T key="p" k="Predictions" />], ["fixtures", <T key="f" k="Fixtures" />], ["results", <T key="r" k="Results" />]] as const;
  const chip = "rounded-xl border border-current/15 px-1 py-2 text-center text-sm font-semibold";

  return (
    <main className="mx-auto max-w-xl px-4 pt-4 pb-28">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">
          Kapiira<span className="text-emerald-500">IQ</span>
        </h1>
        <span className="ml-auto"><LangToggle /></span>
        <AccountButton />
        <a href="https://t.me/kapiiraiq" className="rounded-full bg-sky-600 px-3 py-1.5 text-sm font-semibold text-white">
          Telegram
        </a>
      </header>

      <a href="/play" className="mt-3 block rounded-xl bg-emerald-600 py-2 text-center text-sm font-semibold text-white"><T k="Beat the Model" /></a>

      <a href="/my" className="mt-2 block rounded-xl border border-emerald-600 py-2 text-center text-sm font-semibold text-emerald-600"><T k="My Teams" /></a>

      <a href="/preview" className="mt-2 block text-center text-sm font-semibold text-emerald-600">Match previews &rarr;</a>

      <a href="/tools" className="mt-2 block text-center text-sm font-semibold text-emerald-600">Match filters &rarr;</a>
      <a href="/cranes" className="mt-2 block text-center text-sm font-semibold text-emerald-600">Cranes Hub: AFCON 2027 &rarr;</a>
      <a href="/afcon" className="mt-2 block text-center text-sm font-semibold text-emerald-600">AFCON 2027 groups &rarr;</a>
      <a href="/fanwars" className="mt-2 block text-center text-sm font-semibold text-emerald-600">Fan Wars &rarr;</a>
      <a href="/leagues" className="mt-2 block text-center text-sm font-semibold text-emerald-600">Alumni leagues &rarr;</a>

      <DateStrip />

      <nav className="mt-3 grid grid-cols-3 gap-2">
        {Object.entries(LEAGUES).map(([code, name]) => (
          <a key={code} href={`/?league=${code}&view=${view}`}
            className={`${chip} ${code === league ? "bg-emerald-600 text-white" : ""}`}>
            {name}
          </a>
        ))}
      </nav>

      <p className="mt-3 text-sm opacity-70">
        {results.length === 0
          ? "Track record starts after the first results."
          : `Track record: ${hits} of ${results.length} top picks right.`}{" "}
        <a href={`/record?league=${league}`} className="font-semibold text-emerald-600 underline">Full record</a>
      </p>

      <a href={`/table?league=${league}`} className="mt-1 inline-block text-sm font-semibold text-emerald-600">League table &rarr;</a>

      <div className="mt-3 space-y-3">
        {view === "picks" && (
          <>
            {open.length === 0 && (
              <p className={card}>
                No open predictions. They appear within 2 days of kickoff.{" "}
                <a className="font-semibold text-emerald-600" href={`/?league=${league}&view=fixtures`}>See fixtures</a>
              </p>
            )}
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
                <div className="mt-2 flex justify-between text-sm font-semibold text-emerald-600">
                  <a href={`/match/${p.match_id}`}>Match details</a>
                  <a href={`/match/${p.match_id}#share`}>Share card</a>
                </div>
              </article>
            ))}
          </>
        )}

        {view === "fixtures" && (
          <>
            {days.size === 0 && <p className={card}>No more fixtures in the next 7 days.</p>}
            {[...days].map(([day, items], index) => (
              <details key={`${league}-${day}`} open={index === 0} className={card}>
                <summary className="cursor-pointer font-semibold">
                  {day} <span className="text-sm opacity-60">({items.length})</span>
                </summary>
                <ul className="mt-2 space-y-2 text-sm">
                  {items.map((f) => (
                    <li key={f.id} className="flex gap-3">
                      <span className="opacity-60">{when(f.kickoff_utc).slice(-5)}</span>
                      <a className="underline" href={`/match/${f.id}`}>{short(f.home_team)} v {short(f.away_team)}</a>
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </>
        )}

        {view === "results" && (
          <>
            {results.length === 0 && <p className={card}>No results yet.</p>}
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
                <a href={`/match/${r.match_id}#share`} className="mt-2 block text-sm font-semibold text-emerald-600">Share card</a>
              </article>
            ))}
          </>
        )}
      </div>

      <details className="mt-6 text-xs opacity-70">
        <summary className="cursor-pointer">How to read this</summary>
        <p className="mt-1">
          Times are Kampala time. Experimental means not shown to beat a simple average.
        </p>
      </details>
      <p className="mt-2 flex gap-4 text-xs underline opacity-70">
        <a href="/lite">Lite (saves data)</a>
        <a href="/about">About and method</a>
        <a href="/privacy">Privacy</a>
        <a href="/terms">Terms</a>
      </p>
      <p className="mt-2 text-xs opacity-60"><T k="disclaimer" /></p>

      <nav className="fixed inset-x-0 bottom-0 border-t border-current/10 bg-background pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto grid max-w-xl grid-cols-3">
          {tabs.map(([key, label]) => (
            <a key={key} href={`/?league=${league}&view=${key}`}
              className={`py-4 text-center text-sm font-semibold ${view === key ? "text-emerald-600" : "opacity-60"}`}>
              {label}
            </a>
          ))}
        </div>
      </nav>
    </main>
  );
}










