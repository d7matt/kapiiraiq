import type { Metadata } from "next";
import DateStrip from "../DateStrip";
import { LEAGUES, Match, read, short } from "@/lib/preview";

export const metadata: Metadata = {
  title: "Matches by date",
  description: "Football fixtures and results by date, in Kampala time.",
};

export default async function Day({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const asked = (await searchParams).d ?? "";
  const start = Date.parse(`${asked}T00:00:00+03:00`);
  const d = Number.isNaN(start) ? new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10) : asked;
  const from = new Date(Date.parse(`${d}T00:00:00+03:00`));
  const to = new Date(from.getTime() + 86400000);
  const matches = await read<Match>(
    `matches?select=*&kickoff_utc=gte.${from.toISOString()}&kickoff_utc=lt.${to.toISOString()}&order=kickoff_utc`,
  );
  return (
    <main className="mx-auto max-w-xl space-y-3 px-4 py-5">
      <a href="/" className="text-sm font-semibold text-emerald-600">&larr; Home</a>
      <DateStrip selected={d} />
      {matches.length === 0 && <p className="text-sm opacity-60">No matches on this day.</p>}
      {Object.entries(LEAGUES).map(([code, name]) => {
        const list = matches.filter((m) => m.competition === code);
        if (list.length === 0) return null;
        return (
          <details key={code} open className="rounded-2xl border border-current/10 p-4">
            <summary className="font-semibold">{name} ({list.length})</summary>
            {list.map((m) => (
              <a key={m.id} href={`/match/${m.id}`} className="mt-2 flex gap-3 text-sm">
                <span className="opacity-60">
                  {new Date(m.kickoff_utc).toLocaleTimeString("en-GB", { timeZone: "Africa/Kampala", hour: "2-digit", minute: "2-digit" })}
                </span>
                <span>
                  {short(m.home_team)} {m.status === "FINISHED" ? `${m.home_goals} - ${m.away_goals}` : "v"} {short(m.away_team)}
                </span>
              </a>
            ))}
          </details>
        );
      })}
    </main>
  );
}
