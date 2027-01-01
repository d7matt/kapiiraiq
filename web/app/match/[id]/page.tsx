import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { T } from "../../i18n";
import ShareCard from "../../ShareCard";
import { trends } from "@/lib/trends";

type Match = {
  id: number; competition: string; kickoff_utc: string; status: string;
  home_team_id: number; away_team_id: number; home_team: string; away_team: string;
  home_goals: number | null; away_goals: number | null;
};

async function read<T>(query: string): Promise<T[]> {
  const response = await fetch(`${process.env.SUPABASE_URL}/rest/v1/${query}`, {
    headers: { apikey: process.env.SUPABASE_PUBLISHABLE_KEY ?? "" },
    next: { revalidate: 300 },
  });
  if (!response.ok) throw new Error(`Supabase request failed: HTTP ${response.status}`);
  return response.json();
}

const short = (name: string) => name.replace(/^AFC | A?FC$| CF$/g, "");
const card = "rounded-2xl border border-current/10 bg-current/[0.03] p-4";

function summary(played: Match[], team: number) {
  const games = played
    .filter((m) => m.home_team_id === team || m.away_team_id === team)
    .map((m) => {
      const home = m.home_team_id === team;
      const own = (home ? m.home_goals : m.away_goals) ?? 0;
      const other = (home ? m.away_goals : m.home_goals) ?? 0;
      return { own, other, letter: own > other ? "W" : own === other ? "D" : "L" };
    });
  const n = games.length || 1;
  return {
    count: games.length,
    form: games.slice(-5).map((g) => g.letter).reverse(),
    trends: games,
    scored: games.reduce((s, g) => s + g.own, 0) / n,
    conceded: games.reduce((s, g) => s + g.other, 0) / n,
  };
}

// Points, then goal difference, then goals scored. Some leagues break ties differently.
function table(played: Match[]) {
  const rows = new Map<number, { points: number; diff: number; goals: number }>();
  for (const m of played) {
    for (const [team, own, other] of [
      [m.home_team_id, m.home_goals ?? 0, m.away_goals ?? 0],
      [m.away_team_id, m.away_goals ?? 0, m.home_goals ?? 0],
    ]) {
      const row = rows.get(team) ?? { points: 0, diff: 0, goals: 0 };
      row.points += own > other ? 3 : own === other ? 1 : 0;
      row.diff += own - other;
      row.goals += own;
      rows.set(team, row);
    }
  }
  return [...rows]
    .sort(([, x], [, y]) => y.points - x.points || y.diff - x.diff || y.goals - x.goals)
    .map(([team, row]) => ({ team, ...row }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const [match] = await read<Match>(`matches?select=*&id=eq.${id}`);
  if (!match) notFound();
  const name = `${short(match.home_team)} v ${short(match.away_team)}`;
  const [published] = await read<{ match_id: number }>(`predictions?select=match_id&match_id=eq.${id}`);
  const title = `${name} stats and prediction`;
  const description = `${name}: probabilities, form, table position and recent results.`;
  return published
    ? { title, description, openGraph: { title, description, images: [`/card/match/${id}`] } }
    : { title, description };
}

export default async function MatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const [match] = await read<Match>(`matches?select=*&id=eq.${id}`);
  if (!match) notFound();
  const played = await read<Match>(
    `matches?select=*&competition=eq.${match.competition}&status=eq.FINISHED&order=kickoff_utc`,
  );

  const [prediction] = await read<{ p_home: number; p_draw: number; p_away: number }>(
    `predictions?select=p_home,p_draw,p_away&match_id=eq.${id}`,
  );
  const standings = table(played);
  const teams = [
    [match.home_team_id, short(match.home_team)],
    [match.away_team_id, short(match.away_team)],
  ] as const;
  const stats = teams.map(([team, name]) => {
    const place = standings.findIndex((r) => r.team === team);
    return { name, place: place + 1, points: standings[place]?.points ?? 0, ...summary(played, team) };
  });
  const [home, away] = stats;
  const meetings = played.filter(
    (m) =>
      [m.home_team_id, m.away_team_id].includes(match.home_team_id) &&
      [m.home_team_id, m.away_team_id].includes(match.away_team_id),
  );

  return (
    <main className="mx-auto max-w-xl space-y-3 px-4 py-5">
      <a href={`/?league=${match.competition}`} className="text-sm font-semibold text-emerald-600">
        &larr; Back
      </a>
      <h1 className="text-2xl font-bold">{home.name} v {away.name}</h1>
      {match.status === "FINISHED" && (
        <p className="text-xl font-bold">{match.home_goals} - {match.away_goals}</p>
      )}

      <section className={card}>
        <h2 className="font-semibold">Prediction</h2>
        {prediction ? (
          <dl className="mt-2 grid grid-cols-3 text-center">
            {([[home.name, prediction.p_home], [<T key="d" k="Draw" />, prediction.p_draw], [away.name, prediction.p_away]] as const).map(
              ([label, value], i) => (
                <div key={i}>
                  <dt className="text-xs opacity-70">{label}</dt>
                  <dd className="text-xl font-bold">{Math.round(value * 100)}%</dd>
                </div>
              ),
            )}
          </dl>
        ) : (
          <p className="mt-1 text-sm">Published within 2 days of kickoff.</p>
        )}
      </section>

      {prediction && (
        <ShareCard src={`/card/match/${match.id}`} text={`${home.name} v ${away.name} on KapiiraIQ: https://kapiiraiq.vercel.app/match/${match.id}`} />
      )}

      <section className={card}>
        <h2 className="font-semibold">In numbers</h2>
        {home.count === 0 || away.count === 0 ? (
          <p className="mt-1 text-sm">Not enough matches this season yet.</p>
        ) : (
          <p className="mt-1 text-sm">
            {home.name} score {home.scored.toFixed(1)} and concede {home.conceded.toFixed(1)} a match.{" "}
            {away.name} score {away.scored.toFixed(1)} and concede {away.conceded.toFixed(1)}.
          </p>
        )}
      </section>

      {stats.some((s) => trends(s.name, s.trends).length > 0) && (
        <section className={card}>
          <h2 className="font-semibold">Trends</h2>
          {stats.flatMap((s) => trends(s.name, s.trends)).map((line) => (
            <p key={line} className="mt-1 text-sm">{line}</p>
          ))}
        </section>
      )}

      <section className="grid grid-cols-2 gap-3">
        {stats.map((s) => (
          <div key={s.name} className={card}>
            <h2 className="font-semibold">{s.name}</h2>
            <p className="text-sm opacity-70">
              {s.place ? `Position ${s.place}, ${s.points} pts` : "No results yet"}
            </p>
            <div className="mt-2 flex gap-1">
              {s.form.map((letter, i) => (
                <span
                  key={i}
                  className={`flex h-6 w-6 items-center justify-center rounded text-xs font-bold text-white ${
                    letter === "W" ? "bg-emerald-600" : letter === "D" ? "bg-slate-500" : "bg-red-600"
                  }`}
                >
                  {letter}
                </span>
              ))}
            </div>
            <p className="mt-1 text-xs opacity-60">Last {s.form.length}, newest first</p>
          </div>
        ))}
      </section>

      <section className={card}>
        <h2 className="font-semibold">Meetings this season</h2>
        {meetings.length === 0 && <p className="mt-1 text-sm">None yet.</p>}
        {meetings.map((m) => (
          <p key={m.id} className="mt-1 text-sm">
            {short(m.home_team)} {m.home_goals} - {m.away_goals} {short(m.away_team)}
          </p>
        ))}
      </section>

      {teams.map(([team, name], side) => {
        const games = played.filter((m) => m.home_team_id === team || m.away_team_id === team);
        const venue = games.filter((m) => (side === 0 ? m.home_team_id : m.away_team_id) === team);
        const points = (m: Match) => {
          const own = (m.home_team_id === team ? m.home_goals : m.away_goals) ?? 0;
          const other = (m.home_team_id === team ? m.away_goals : m.home_goals) ?? 0;
          return own > other ? 3 : own === other ? 1 : 0;
        };
        const won = venue.filter((m) => points(m) === 3).length;
        const drawn = venue.filter((m) => points(m) === 1).length;
        return (
          <section key={team} className={card}>
            <h2 className="font-semibold">{name}: recent results</h2>
            <p className="text-xs opacity-60">
              {side === 0 ? "At home" : "Away"} this season: {won} won, {drawn} drawn,{" "}
              {venue.length - won - drawn} lost
            </p>
            <ul className="mt-2 space-y-1 text-sm">
              {games.slice(-5).reverse().map((m) => (
                <li key={m.id} className="flex justify-between gap-2">
                  <span>
                    <span className="opacity-60">
                      {new Date(m.kickoff_utc).toLocaleDateString("en-GB", { timeZone: "Africa/Kampala", day: "numeric", month: "short" })}
                    </span>{" "}
                    {short(m.home_team)} {m.home_goals} - {m.away_goals} {short(m.away_team)}
                  </span>
                  <b className={points(m) === 3 ? "text-emerald-600" : points(m) === 1 ? "opacity-60" : "text-red-600"}>
                    {points(m) === 3 ? "W" : points(m) === 1 ? "D" : "L"}
                  </b>
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      <a
        className={`${card} block text-sm font-semibold text-emerald-600`}
        href={`https://news.google.com/search?q=${encodeURIComponent(`${home.name} ${away.name} team news`)}`}
        target="_blank"
        rel="noopener noreferrer"
      >
        Latest team news (opens Google News) &rarr;
      </a>

      <p className="text-xs opacity-60">
        League matches this season only. These figures describe past games and are not the model&apos;s
        full reasoning. 18+.
      </p>
    </main>
  );
}


