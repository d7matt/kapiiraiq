import type { Metadata } from "next";
import { ARTICLES, LEAGUES, Article, date, path, read, short } from "@/lib/preview";

export const metadata: Metadata = {
  title: "Football match previews and predictions | KapiiraIQ",
  description: "Matchday previews with probabilities and form for Europe's top leagues and the Champions League.",
  alternates: { canonical: "/preview" },
};
export const revalidate = 600;

export default async function Previews() {
  const items = await read<Article>(`${ARTICLES}&order=kickoff_utc.desc&limit=60`);
  const days = new Map<string, Article[]>();
  for (const a of items) {
    const day = date(a.matches.kickoff_utc);
    days.set(day, [...(days.get(day) ?? []), a]);
  }
  return (
    <main className="mx-auto max-w-xl space-y-3 px-4 py-5">
      <a href="/" className="text-sm font-semibold text-emerald-600">&larr; Home</a>
      <h1 className="text-2xl font-bold">Match previews</h1>
      {[...days].map(([day, list]) => (
        <section key={day}>
          <h2 className="mb-1 mt-4 font-semibold">{day}</h2>
          {list.map((a) => (
            <a key={a.match_id} href={path(a.matches)} className="block border-t border-current/10 py-2 text-sm">
              {short(a.matches.home_team)} v {short(a.matches.away_team)}
              <span className="block text-xs opacity-60">{LEAGUES[a.matches.competition]}</span>
            </a>
          ))}
        </section>
      ))}
    </main>
  );
}
