import type { Metadata } from "next";
import { read, short } from "@/lib/preview";

export const metadata: Metadata = {
  title: "Fan Wars",
  description: "Which club's fans predict best this week? Bragging rights only.",
};

const CLUB_LEAGUES: Record<string, string> = {
  PL: "Premier League", PD: "La Liga", SA: "Serie A", BL1: "Bundesliga", FL1: "Ligue 1",
};
type Row = { team: string; this_week: boolean; fans: number; picks: number; correct: number };
const card = "rounded-2xl border border-current/10 bg-current/[0.03] p-4";

export default async function FanWars({ searchParams }: { searchParams: Promise<{ league?: string }> }) {
  const asked = (await searchParams).league ?? "PL";
  const league = asked in CLUB_LEAGUES ? asked : "PL";
  const rows = await read<Row>(`fan_wars?select=*&league=eq.${league}`).catch(() => null);

  return (
    <main className="mx-auto max-w-xl space-y-3 px-4 py-5 text-sm">
      <a href="/play" className="font-semibold text-emerald-600">&larr; Beat the Model</a>
      <h1 className="text-2xl font-bold">Fan Wars</h1>
      <p className="opacity-70">Whose fans call results best? Bragging rights only: no money and no prizes.</p>
      <nav className="flex flex-wrap gap-2">
        {Object.entries(CLUB_LEAGUES).map(([code, name]) => (
          <a key={code} href={`/fanwars?league=${code}`}
            className={`rounded-full border border-current/15 px-3 py-1 text-xs font-semibold ${code === league ? "bg-emerald-600 text-white" : ""}`}>
            {name} fans
          </a>
        ))}
      </nav>

      {rows === null ? (
        <p className={card}>Fan Wars is not available right now.</p>
      ) : (
        [true, false].map((current) => {
          const table = rows
            .filter((r) => r.this_week === current)
            .sort((a, b) => b.correct / b.picks - a.correct / a.picks || b.picks - a.picks);
          return (
            <section key={String(current)} className={card}>
              <h2 className="font-semibold">{current ? "This week" : "Last week"}</h2>
              {table.length === 0 && <p className="mt-1">No club has 3 fans with finished picks yet.</p>}
              {table.map((r, i) => (
                <p key={r.team} className="mt-2 flex justify-between gap-2">
                  <span>{i + 1}. {short(r.team)} <span className="text-xs opacity-60">{r.fans} fans</span></span>
                  <b>{Math.round((100 * r.correct) / r.picks)}% <span className="text-xs opacity-60">{r.correct}/{r.picks}</span></b>
                </p>
              ))}
            </section>
          );
        })
      )}

      <section className={card}>
        <h2 className="font-semibold">How to join</h2>
        <p className="mt-1">
          Choose your club on <a className="underline" href="/my">My Teams</a>, then make picks on{" "}
          <a className="underline" href="/play">Beat the Model</a>. All your result picks count for your club.
        </p>
        <p className="mt-1 text-xs opacity-60">Weeks start on Monday, Kampala time. A club appears once 3 fans have finished picks.</p>
      </section>
    </main>
  );
}
