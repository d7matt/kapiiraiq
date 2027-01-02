import Pitch from "../Pitch";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Event, Game, Player, Team, season, standings, suspended, tally } from "@/lib/league";
import { League, when } from "@/lib/leagueData";
import { read } from "@/lib/preview";
import ShareCard from "../../ShareCard";
import CountView from "./CountView";

type Props = { params: Promise<{ slug: string }> };
const card = "rounded-2xl border border-current/10 bg-current/[0.03] p-4";

async function find(slug: string) {
  if (!/^[a-z0-9-]{3,40}$/.test(slug)) notFound();
  const [league] = await read<League>(`al_leagues?select=*&slug=eq.${slug}`);
  if (!league) notFound();
  return league;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const league = await find((await params).slug);
  return { title: league.name, description: `${league.name}: table, fixtures, top scorers and cards.` };
}

export default async function LeaguePage({ params, searchParams }: Props & { searchParams: Promise<{ season?: string }> }) {
  const league = await find((await params).slug);
  const of = `select=*&league_id=eq.${league.id}`;
  const [teams, players, allGames, allEvents] = await Promise.all([
    read<Team>(`al_teams?${of}`), read<Player>(`al_players?${of}`),
    read<Game>(`al_matches?${of}&order=kickoff_utc`), read<Event>(`al_events?${of}`),
  ]);
  const { year, years, games, events } = season(allGames, allEvents, (await searchParams).season);
  const team = (id: number) => teams.find((t) => t.id === id)?.name ?? "";
  const lines = standings(teams, games, league);
  const named = (rows: ReturnType<typeof tally>) => rows.slice(0, 10).map(({ player, count }) => (
    <p key={player.id} className="mt-1 flex justify-between gap-2">
      <span>{player.name} <span className="text-xs opacity-60">{team(player.team_id)}</span></span><b>{count}</b>
    </p>
  ));
  const banned = suspended(players, games, events, league);
  const keepers = lines.filter((l) => l.clean > 0).sort((a, b) => b.clean - a.clean).slice(0, 5);

  return (
    <main className="mx-auto max-w-xl space-y-3 px-4 py-5 text-sm">
      <a href="/leagues" className="font-semibold text-emerald-600">&larr; All leagues</a>
      <h1 className="sr-only">{league.name}</h1>
      <Pitch title={league.name} />
      <nav aria-label="Sections" className="sticky top-0 z-10 -mx-4 flex gap-2 overflow-x-auto bg-background px-4 py-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
        {["Table", "Matches", "Scorers", "Awards", "Squads", "Rules"].map((s) => (
          <a key={s} href={`#${s.toLowerCase()}`} className="shrink-0 rounded-full border border-current/15 px-4 py-2 font-semibold">{s}</a>
        ))}
      </nav>
      <CountView league={league.id} />
      {years.length > 1 && (
        <p className="flex gap-3">
          {years.map((y) => <a key={y} href={`/leagues/${league.slug}?season=${y}`} className={y === year ? "font-bold" : "underline"}>{y}</a>)}
        </p>
      )}
      {league.sponsor && <p className="font-semibold text-emerald-600">Sponsored by {league.sponsor}</p>}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {league.sponsor_logo && <img src={league.sponsor_logo} alt={`${league.sponsor ?? "Sponsor"} logo`} className="max-h-20 rounded-lg" />}

      <section className={card}>
        <h2 id="table" className="scroll-mt-16 text-base font-bold">Table</h2>
        <table className="mt-2 w-full tabular-nums">
          <thead className="text-xs opacity-60">
            <tr className="text-right"><th className="text-left">Team</th><th>P</th><th>GD</th><th>Pts</th></tr>
          </thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={l.team.id} className="border-t border-current/10 text-right">
                <td className="py-1 text-left">
                  {i + 1}. {l.team.name}
                  {l.team.sponsor && <span className="block text-xs opacity-60">{l.team.sponsor}</span>}
                </td>
                <td>{l.played}</td><td>{l.diff}</td>
                <td>{l.points}{l.team.points_deducted > 0 && "*"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-1 text-xs opacity-60">* points deducted</p>
        <ShareCard count={league.id} src={`/card/standings/${league.slug}?season=${year}`} text={`${league.name} standings`} />
      </section>

      <section className={card}>
        <h2 id="matches" className="scroll-mt-16 text-base font-bold">Matches</h2>
        {games.map((g) => {
          const done = g.home_goals !== null;
          const line = `${team(g.home_id)} ${done ? `${g.home_goals} - ${g.away_goals}` : "v"} ${team(g.away_id)}`;
          const best = events.find((e) => e.match_id === g.id && e.kind === "potm");
          const player = players.find((p) => p.id === best?.player_id);
          return (
            <div key={g.id} className="mt-3">
              <p className="font-medium">{line}{g.walkover && " (walkover)"}
                {g.pen_winner && g.home_goals === g.away_goals ? ` (${team(g.pen_winner)} on penalties)` : ""}</p>
              <p className="text-xs opacity-60">{g.stage && g.stage !== "league" && `${g.stage === "cup" ? "Cup" : "Plate"} ${g.round === 2 ? "final" : g.round === 4 ? "semi-final" : "quarter-final"} - `}
                {when(g.kickoff_utc)}{g.pitch && ` - ${g.pitch}`}</p>
              {player && <p className="text-xs">Player of the Match: {player.name}</p>}
              {best && player && <ShareCard count={league.id} src={`/card/potm/${best.id}`} text={`${league.name} Player of the Match: ${player.name}`} />}
              {done && <ShareCard count={league.id} src={`/card/league/${g.id}`} text={`${league.name}: ${line}`} />}
            </div>
          );
        })}
      </section>

      <section className={card}><h2 id="scorers" className="scroll-mt-16 text-base font-bold">Golden Boot</h2>{named(tally(players, events, "goal"))}</section>
      <section className={card}>
        <h2 className="font-semibold">Golden Glove (clean sheets by team)</h2>
        {keepers.map((l) => <p key={l.team.id} className="mt-1 flex justify-between"><span>{l.team.name}</span><b>{l.clean}</b></p>)}
      </section>
      <section className={card}>
        <h2 id="awards" className="scroll-mt-16 text-base font-bold">Player of the Match awards</h2>{named(tally(players, events, "potm"))}
        <h2 className="mt-3 font-semibold">Fair Play</h2>
        <p className="text-xs opacity-60">Fewest card points: yellow 1, red 3</p>
        {teams.map((t) => ({
          name: t.name,
          points: events.filter((e) => players.find((p) => p.id === e.player_id)?.team_id === t.id)
            .reduce((sum, e) => sum + (e.kind === "yellow" ? 1 : e.kind === "red" ? 3 : 0), 0),
        })).sort((a, b) => a.points - b.points || a.name.localeCompare(b.name)).slice(0, 3).map((t) => (
          <p key={t.name} className="mt-1 flex justify-between"><span>{t.name}</span><b>{t.points}</b></p>
        ))}
      </section>
      <section className={card}>
        <h2 className="font-semibold">Discipline</h2>
        {banned.map((p) => <p key={p.id} className="text-red-600">Suspended: {p.name} ({team(p.team_id)}), matches to miss: {p.left}</p>)}
        <p className="mt-2 text-xs opacity-60">Yellow cards</p>{named(tally(players, events, "yellow"))}
        <p className="mt-2 text-xs opacity-60">Red cards</p>{named(tally(players, events, "red"))}
      </section>
      <section className={card}>
        <h2 id="squads" className="scroll-mt-16 text-base font-bold">Squads</h2>
        {teams.map((t) => (
          <details key={t.id} className="mt-2">
            <summary>{t.name}</summary>
            {players.filter((p) => p.team_id === t.id).map((p) => (
              <p key={p.id} className="mt-1"><a className="underline" href={`/leagues/${league.slug}/player/${p.id}`}>{p.name}</a>{p.intake && ` (${p.intake})`}{p.verified ? " - verified" : " - not verified"}</p>
            ))}
          </details>
        ))}
      </section>
      <section className={card}>
        <h2 id="rules" className="scroll-mt-16 text-base font-bold">Rules</h2>
        <p className="mt-1">
          Win {league.win_points}, draw {league.draw_points}. Level teams: {league.tiebreak === "goals"
            ? "goal difference, goals scored, then head-to-head"
            : "head-to-head, then goal difference and goals scored"}.
          {league.yellow_limit > 0 && ` Every ${league.yellow_limit} yellow cards: ${league.yellow_ban} match ban.`}
          {` Red card: ${league.red_ban} match ban. Walkover: ${league.walkover_goals}-0.`}
        </p>
        {league.rules_text && <p className="mt-2 whitespace-pre-line">{league.rules_text}</p>}
      </section>
      <p className="text-xs opacity-60">
        <a className="underline" href={`/leagues/${league.slug}/admin`}>League admin</a> - Powered by <a className="underline" href="/">KapiiraIQ</a>
      </p>
    </main>
  );
}
