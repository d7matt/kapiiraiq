import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ARTICLES, LEAGUES, Match, Article, date, path, read, short } from "@/lib/preview";

type Props = { params: Promise<{ slug: string }> };

async function load(slug: string) {
  const id = parseInt(slug, 10);
  if (!Number.isInteger(id)) notFound();
  const [article] = await read<Article>(`${ARTICLES}&match_id=eq.${id}`);
  if (!article) notFound();
  return article;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const m = (await load((await params).slug)).matches;
  const name = `${short(m.home_team)} v ${short(m.away_team)}`;
  return {
    title: `${name} prediction and preview, ${date(m.kickoff_utc)} | KapiiraIQ`,
    description: `${name} (${LEAGUES[m.competition]}): win, draw and away probabilities, recent form and a public track record.`,
    alternates: { canonical: path(m) },
  };
}

function form(played: Match[], team: number, name: string) {
  const games = played.filter((g) => g.home_team_id === team || g.away_team_id === team).slice(-5);
  if (games.length === 0) return `${name} have no earlier league results on record this season.`;
  let won = 0, drawn = 0, scored = 0, conceded = 0;
  for (const g of games) {
    const home = g.home_team_id === team;
    const own = (home ? g.home_goals : g.away_goals) ?? 0;
    const other = (home ? g.away_goals : g.home_goals) ?? 0;
    scored += own;
    conceded += other;
    if (own > other) won++;
    else if (own === other) drawn++;
  }
  const last = games[games.length - 1];
  return `In their last ${games.length} matches in this competition, ${name} won ${won}, drew ${drawn} and lost ${
    games.length - won - drawn}, scoring ${scored} and conceding ${conceded}. Their latest result was ${
    short(last.home_team)} ${last.home_goals}-${last.away_goals} ${short(last.away_team)}.`;
}

export default async function Preview({ params }: Props) {
  const a = await load((await params).slug);
  const m = a.matches;
  const home = short(m.home_team);
  const away = short(m.away_team);
  // Only results from before this kickoff, so the preview stays a preview.
  const played = await read<Match>(
    `matches?select=*&competition=eq.${m.competition}&status=eq.FINISHED&kickoff_utc=lt.${
      encodeURIComponent(m.kickoff_utc)}&order=kickoff_utc`,
  );
  const best = Math.max(a.p_home, a.p_draw, a.p_away);
  const pick = best === a.p_home ? `${home} winning` : best === a.p_away ? `${away} winning` : "a draw";
  const strength = best >= 0.6 ? "clearly favours" : best >= 0.45 ? "leans towards" : "sees a close match, just tipping";
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const result = m.home_goals === null ? null
    : m.home_goals > m.away_goals! ? a.p_home : m.home_goals === m.away_goals ? a.p_draw : a.p_away;

  return (
    <main className="mx-auto max-w-xl space-y-3 px-4 py-5 leading-relaxed">
      <a href="/preview" className="text-sm font-semibold text-emerald-600">&larr; All previews</a>
      <h1 className="text-2xl font-bold">{home} v {away}: preview and prediction</h1>
      <p className="text-sm opacity-60">{LEAGUES[m.competition]} &middot; {date(m.kickoff_utc)}</p>
      {m.status === "FINISHED" && (
        <p className="rounded-xl border border-current/15 p-3 font-semibold">
          Full time: {home} {m.home_goals}-{m.away_goals} {away}.{" "}
          {result === best ? "Our most likely outcome happened." : "Our most likely outcome did not happen."}
        </p>
      )}
      <h2 className="text-lg font-semibold">What the model expects</h2>
      <p>
        Our model {strength} {pick}. It gives {home} a {pct(a.p_home)} chance, the draw {pct(a.p_draw)} and{" "}
        {away} {pct(a.p_away)}.
        {a.top_scores?.[0] && ` The single most likely score is ${a.top_scores[0].score}, though exact scores are hard to call.`}
      </p>
      <h2 className="text-lg font-semibold">{home} form</h2>
      <p>{form(played, m.home_team_id, home)}</p>
      <h2 className="text-lg font-semibold">{away} form</h2>
      <p>{form(played, m.away_team_id, away)}</p>
      <p>
        <a className="font-semibold text-emerald-600" href={`/match/${m.id}`}>Full match stats</a> &middot;{" "}
        <a className="font-semibold text-emerald-600" href="/play">Make your own pick</a>
      </p>
      <p className="text-xs opacity-60">18+. Statistical estimates, not betting advice. No outcome is guaranteed.</p>
    </main>
  );
}
