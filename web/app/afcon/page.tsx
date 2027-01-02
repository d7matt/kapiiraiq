import type { Metadata } from "next";
import { Line, table, thirds } from "@/lib/groups";
import { Match, read, short } from "@/lib/preview";

export const metadata: Metadata = {
  title: "AFCON 2027 groups",
  description: "AFCON 2027 group tables, best third-placed teams and fixtures, in Kampala time.",
};

const card = "rounded-2xl border border-current/10 bg-current/[0.03] p-4";

function Table({ title, lines, through }: { title: string; lines: Line[]; through: number }) {
  return (
    <section className={card}>
      <h2 className="font-semibold">{title}</h2>
      <table className="mt-2 w-full tabular-nums">
        <thead className="text-xs opacity-60">
          <tr className="text-right"><th className="text-left">Team</th><th>P</th><th>GD</th><th>Pts</th></tr>
        </thead>
        <tbody>
          {lines.map((l, i) => (
            <tr key={l.team} className={`border-t border-current/10 text-right ${i < through ? "font-semibold text-emerald-600" : ""}`}>
              <td className="py-1 text-left">{i + 1}. {short(l.team)}</td><td>{l.played}</td><td>{l.diff}</td><td>{l.points}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export default async function Afcon() {
  const matches = await read<Match>("matches?select=*&competition=eq.AFCON&order=kickoff_utc");
  // The fixtures loader stores the group (A = 1) as the matchday; knockout matches have none.
  const numbers = [...new Set(matches.flatMap((m) => (m.matchday ? [m.matchday] : [])))].sort((a, b) => a - b);
  const groups = numbers.map((n) => ({
    name: `Group ${String.fromCharCode(64 + n)}`,
    lines: table(
      matches.filter((m) => m.matchday === n).map((m) => ({
        home: m.home_team, away: m.away_team, homeGoals: m.home_goals, awayGoals: m.away_goals,
      })),
    ),
  }));

  return (
    <main className="mx-auto max-w-xl space-y-3 px-4 py-5 text-sm">
      <a href="/" className="font-semibold text-emerald-600">&larr; Back</a>
      <h1 className="text-2xl font-bold">AFCON 2027</h1>
      <p className="opacity-70">19 June to 17 July in Uganda, Kenya and Tanzania. The top two in each group and the four best third-placed teams advance.</p>
      <a href="/cranes" className="block font-semibold text-emerald-600">Cranes Hub: Uganda&apos;s road to AFCON</a>

      {groups.length === 0 && <p className={card}>Groups and fixtures will appear here after the draw.</p>}
      {groups.map((g) => <Table key={g.name} title={g.name} lines={g.lines} through={2} />)}
      {groups.length > 1 && <Table title="Best third-placed teams" lines={thirds(groups.map((g) => g.lines))} through={4} />}

      {matches.length > 0 && (
        <section className={card}>
          <h2 className="font-semibold">Matches</h2>
          {matches.map((m) => (
            <a key={m.id} href={`/match/${m.id}`} className="mt-2 block">
              <p className="font-medium">
                {short(m.home_team)} {m.home_goals === null ? "v" : `${m.home_goals} - ${m.away_goals}`} {short(m.away_team)}
              </p>
              <p className="text-xs opacity-60">
                {new Date(m.kickoff_utc).toLocaleString("en-GB", {
                  timeZone: "Africa/Kampala", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
                })}
              </p>
            </a>
          ))}
        </section>
      )}
      <p className="text-xs opacity-60">Scores are after 90 minutes. Teams fully level are listed by name until lots are drawn. Not affiliated with CAF.</p>
    </main>
  );
}
