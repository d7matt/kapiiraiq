import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "About and method",
  description: "How KapiiraIQ makes its football probabilities, how they were tested and where the data comes from.",
};

export default function About() {
  const h = "pt-2 text-base font-semibold";
  return (
    <main className="mx-auto max-w-xl space-y-3 px-4 py-5 text-sm">
      <a href="/" className="font-semibold text-emerald-600">&larr; Back</a>
      <h1 className="text-2xl font-bold">About and method</h1>
      <p>KapiiraIQ gives football probabilities for people in Uganda. It is not a betting site: no stakes, no bookmaker links and no prizes. 18+.</p>

      <h2 className={h}>How the numbers are made</h2>
      <p>A statistical model (Dixon-Coles) estimates each team&apos;s attack and defence from past results, giving recent matches more weight. The Champions League uses a model that combines several leagues.</p>
      <p>Predictions are published within 2 days of kickoff. The database records the time and blocks later edits or deletion.</p>

      <h2 className={h}>What &quot;Tested&quot; means</h2>
      <p>We ran the model over past matches, using only what was known before each one. A market is marked Tested if it did better than a simple average. Everything else is Experimental.</p>
      <p>Score used: log loss, where lower is better. Premier League win, draw, away: 1.0427 for the model and 1.0854 for the simple average. Champions League, 297 matches: 0.9269 and 1.0192.</p>
      <p>Win, draw and away also passed for La Liga, Serie A, Bundesliga and Ligue 1. Over 1.5 goals passed for La Liga only. The season forecast has not been tested.</p>
      <p>We removed Over 3.5 goals because it did not agree with our other goal figures.</p>
      <p>A past test does not guarantee future results. See how published predictions have done in the <a className="underline" href="/record">track record</a>.</p>

      <h2 className={h}>Data</h2>
      <p>Fixtures and results come from the Football-Data.org API. Past seasons used by the model come from football-data.co.uk.</p>

      <h2 className={h}>Contact</h2>
      <p>Signed-in users can send feedback from the <a className="underline" href="/profile">profile page</a>. Updates are on our <a className="underline" href="https://t.me/kapiiraiq">Telegram channel</a>.</p>
    </main>
  );
}
