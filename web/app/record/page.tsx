import type { Metadata } from "next";
import { LEAGUES, read, short } from "@/lib/preview";
import { Published, Score, calibration, hit, markets, summary } from "@/lib/record";

export const metadata: Metadata = {
  title: "Track record",
  description: "Every finished KapiiraIQ prediction, dated, with hits, misses, Brier scores and calibration.",
  alternates: { canonical: "/record" },
};

type Row = {
  match_id: number; kickoff_utc: string; created_at: string;
  p_home: number; p_draw: number; p_away: number;
  p_over_1_5: number | null; p_over_2_5: number; p_over_3_5: number | null; p_btts: number;
  matches: { competition: string; home_team: string; away_team: string; home_goals: number | null; away_goals: number | null };
};
type Finished = { competition: string; kickoff_utc: string; home_goals: number | null; away_goals: number | null };

// Supabase returns at most 1000 rows at a time, so ask page by page.
async function readAll<T>(query: string): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; ; offset += 1000) {
    const page = await read<T>(`${query}&limit=1000&offset=${offset}`);
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    timeZone: "Africa/Kampala", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
const pct = (v: number) => `${Math.round(v * 100)}%`;
const card = "rounded-2xl border border-current/10 bg-current/[0.03] p-4";
const SIZE = 50;

export default async function Record({ searchParams }: { searchParams: Promise<{ league?: string; page?: string }> }) {
  const params = await searchParams;
  const league = params.league && params.league in LEAGUES ? params.league : "";

  const [rows, finished] = await Promise.all([
    readAll<Row>(
      "predictions?select=*,matches!inner(competition,home_team,away_team,home_goals,away_goals,status)" +
        "&matches.status=eq.FINISHED&order=kickoff_utc.desc,match_id.desc",
    ),
    readAll<Finished>("matches?select=competition,kickoff_utc,home_goals,away_goals&status=eq.FINISHED&order=kickoff_utc,id"),
  ]);

  const all: Score[] = finished
    .filter((m) => m.home_goals !== null && m.away_goals !== null)
    .map((m) => ({ competition: m.competition, kickoff: m.kickoff_utc, homeGoals: m.home_goals!, awayGoals: m.away_goals! }));
  const published: (Published & { row: Row })[] = rows
    .filter((r) => r.matches.home_goals !== null && r.matches.away_goals !== null)
    .filter((r) => !league || r.matches.competition === league)
    .map((r) => ({
      row: r, kickoff: r.kickoff_utc, competition: r.matches.competition,
      homeGoals: r.matches.home_goals!, awayGoals: r.matches.away_goals!,
      pHome: r.p_home, pDraw: r.p_draw, pAway: r.p_away,
      pOver15: r.p_over_1_5, pOver25: r.p_over_2_5, pOver35: r.p_over_3_5, pBtts: r.p_btts,
    }));

  const s = summary(published, all);
  const pages = Math.max(1, Math.ceil(published.length / SIZE));
  const page = Math.min(pages, Math.max(1, Math.floor(Number(params.page)) || 1));
  const link = (code: string, n = 1) => `/record?league=${code}&page=${n}`;

  return (
    <main className="mx-auto max-w-xl space-y-3 px-4 py-5 text-sm">
      <a href="/" className="font-semibold text-emerald-600">&larr; Back</a>
      <h1 className="text-2xl font-bold">Track record</h1>
      <p className="opacity-70">
        Every published prediction for a finished match. Each one was locked before kickoff and cannot be edited or deleted.
      </p>

      <nav className="flex flex-wrap gap-2">
        {[["", "All"], ...Object.entries(LEAGUES)].map(([code, name]) => (
          <a key={code} href={link(code)}
            className={`rounded-full border border-current/15 px-3 py-1 text-xs font-semibold ${code === league ? "bg-emerald-600 text-white" : ""}`}>
            {name}
          </a>
        ))}
      </nav>

      {published.length === 0 ? (
        <p className={card}>No finished predictions yet.</p>
      ) : (
        <>
          <section className={card}>
            <h2 className="font-semibold">Win, draw, away</h2>
            <p className="mt-1">
              Top pick right in <b>{s.hits} of {s.count}</b>. The stated chances pointed to about {s.expectedHits.toFixed(1)}.
            </p>
            <table className="mt-2 w-full tabular-nums">
              <thead className="text-xs opacity-60">
                <tr className="text-right"><th className="text-left">Lower is better</th><th>Model</th><th>Simple average</th></tr>
              </thead>
              <tbody>
                <tr className="text-right"><td className="py-1 text-left">Brier score</td><td>{s.brier.toFixed(3)}</td><td>{s.baseBrier.toFixed(3)}</td></tr>
                <tr className="text-right"><td className="py-1 text-left">Log loss</td><td>{s.logLoss.toFixed(3)}</td><td>{s.baseLogLoss.toFixed(3)}</td></tr>
              </tbody>
            </table>
            {s.count < 100 && (
              <p className="mt-2 text-xs text-amber-600">Only {s.count} matches so far. Too few to prove anything either way.</p>
            )}
            <p className="mt-2 text-xs opacity-60">
              Simple average means how often each result happened in that competition earlier this season.
            </p>
          </section>

          <section className={card}>
            <h2 className="font-semibold">Calibration</h2>
            <p className="text-xs opacity-60">When the model said a result had this chance, how often did it happen?</p>
            <table className="mt-2 w-full tabular-nums">
              <thead className="text-xs opacity-60">
                <tr className="text-right"><th className="text-left">Band</th><th>Cases</th><th>Said</th><th>Happened</th></tr>
              </thead>
              <tbody>
                {calibration(published).filter((b) => b.count > 0).map((b) => (
                  <tr key={b.label} className="border-t border-current/10 text-right">
                    <td className="py-1 text-left">{b.label}</td><td>{b.count}</td><td>{pct(b.said)}</td><td>{pct(b.happened)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className={card}>
            <h2 className="font-semibold">Other markets</h2>
            <table className="mt-2 w-full text-xs tabular-nums">
              <thead className="opacity-60">
                <tr className="text-right"><th className="text-left">Market</th><th>Said</th><th>Happened</th><th>Brier</th><th>Average</th></tr>
              </thead>
              <tbody>
                {markets(published, all).filter((m) => m.count > 0).map((m) => (
                  <tr key={m.label} className="border-t border-current/10 text-right">
                    <td className="py-1 text-left">{m.label} ({m.count})</td>
                    <td>{pct(m.said)}</td><td>{pct(m.happened)}</td><td>{m.brier.toFixed(3)}</td><td>{m.baseBrier.toFixed(3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <h2 className="pt-2 font-semibold">Every prediction</h2>
          {published.slice((page - 1) * SIZE, page * SIZE).map((p) => (
            <a key={p.row.match_id} href={`/match/${p.row.match_id}`} className={`${card} block`}>
              <p className="text-xs opacity-60">{when(p.kickoff)} &middot; {LEAGUES[p.competition]}</p>
              <p className="font-semibold">
                {short(p.row.matches.home_team)} {p.homeGoals} - {p.awayGoals} {short(p.row.matches.away_team)}{" "}
                <span className={hit(p) ? "text-emerald-600" : "text-red-600"}>{hit(p) ? "Hit" : "Miss"}</span>
              </p>
              <p>Home {pct(p.pHome)} / Draw {pct(p.pDraw)} / Away {pct(p.pAway)}</p>
              <p className="text-xs opacity-60">Locked {when(p.row.created_at)}</p>
            </a>
          ))}
          <div className="flex justify-between">
            {page > 1 ? <a className="underline" href={link(league, page - 1)}>&larr; Newer</a> : <span />}
            <span className="opacity-60">Page {page} of {pages}</span>
            {page < pages ? <a className="underline" href={link(league, page + 1)}>Older &rarr;</a> : <span />}
          </div>
        </>
      )}
      <p className="text-xs opacity-60">Times are Kampala time. 18+. Statistical estimates, not betting advice.</p>
    </main>
  );
}
