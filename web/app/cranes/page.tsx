import type { Metadata } from "next";
import { read } from "@/lib/preview";

export const metadata: Metadata = {
  title: "Cranes Hub: Uganda and AFCON 2027",
  description: "Uganda Cranes qualifying table, recent results, March 2027 fixtures and early model estimates.",
};

type Locked = {
  home_team: string; away_team: string; created_at: string; p_home: number; p_draw: number; p_away: number;
};

type Result = { home_team: string; away_team: string; home_goals: number; away_goals: number };

// Typed in by hand. Results to 17 November 2026; estimates made on 1 January 2027.
const TABLE = [["Uganda", 6], ["Libya", 5], ["Botswana", 4], ["Tunisia", 3]] as const;
const NEXT = [
  { date: "24 March 2027", home: "Uganda", away: "Tunisia", chances: [27, 30, 43] },
  { date: "28 March 2027", home: "Libya", away: "Uganda", chances: [39, 31, 30] },
];
const RESULTS = [
  ["17 Nov 2026", "Botswana 1 - 1 Uganda", "AFCON qualifier"],
  ["14 Nov 2026", "Uganda 1 - 1 Botswana", "AFCON qualifier"],
  ["5 Oct 2026", "Uganda 1 - 1 DR Congo", "Friendly"],
  ["2 Oct 2026", "DR Congo 0 - 2 Uganda", "Friendly"],
  ["29 Sep 2026", "Uganda 1 - 0 Libya", "AFCON qualifier"],
  ["24 Sep 2026", "Tunisia 1 - 1 Uganda", "AFCON qualifier"],
];

export default async function Cranes() {
  // If the table cannot be read, the page still shows the early estimates.
  const locked = await read<Locked>("cranes_predictions?select=*").catch(() => []);
  const results = await read<Result>("cranes_results?select=*").catch(() => []);
  const card = "rounded-2xl border border-current/10 bg-current/[0.03] p-4";
  return (
    <main className="mx-auto max-w-xl space-y-3 px-4 py-5 text-sm">
      <a href="/" className="font-semibold text-emerald-600">&larr; Back</a>
      <h1 className="text-2xl font-bold">Cranes Hub</h1>
      <p className="opacity-70">
        AFCON 2027 runs from 19 June to 17 July in Uganda, Kenya and Tanzania. Uganda has already qualified as a co-host.
      </p>

      <h2 className="pt-2 font-semibold">March qualifiers</h2>
      {NEXT.map((m) => {
        const p = locked.find((l) => l.home_team === m.home && l.away_team === m.away);
        const chances = p ? [p.p_home, p.p_draw, p.p_away].map((v) => Math.round(v * 100)) : m.chances;
        const r = results.find((x) => x.home_team === m.home && x.away_team === m.away);
        const happened = !r ? null : r.home_goals > r.away_goals ? 0 : r.home_goals === r.away_goals ? 1 : 2;
        const verdict = p && happened !== null
          ? [p.p_home, p.p_draw, p.p_away][happened] >= Math.max(p.p_home, p.p_draw, p.p_away) ? "Hit" : "Miss"
          : null;
        return (
        <section key={m.date} className={card}>
          <p className="text-xs opacity-60">{m.date} (date may change) &middot; <span className="text-amber-600">
            {p ? `Locked ${new Date(p.created_at).toLocaleDateString("en-GB", { timeZone: "Africa/Kampala", day: "numeric", month: "short" })}` : "Early estimate"}, Experimental
          </span></p>
          <p className="font-semibold">
            {r ? `${m.home} ${r.home_goals} - ${r.away_goals} ${m.away}` : `${m.home} v ${m.away}`}{" "}
            {verdict && <span className={verdict === "Hit" ? "text-emerald-600" : "text-red-600"}>{verdict}</span>}
          </p>
          <dl className="mt-2 grid grid-cols-3 text-center">
            {[m.home, "Draw", m.away].map((label, i) => (
              <div key={label}>
                <dt className="text-xs opacity-70">{label}</dt>
                <dd className="text-xl font-bold">{chances[i]}%</dd>
              </div>
            ))}
          </dl>
        </section>
        );
      })}
      <p className="text-xs opacity-60">
        Early estimates were made on 1 January 2027. The official prediction is locked 2 days before kickoff.
        Both use past results only, not squads or injuries, and are not yet counted in the track record. This model has been tested on AFCON finals, not on qualifiers.
      </p>

      <section className={card}>
        <h2 className="font-semibold">Group H after 4 matches</h2>
        {TABLE.map(([team, points], i) => (
          <p key={team} className="mt-1 flex justify-between">
            <span>{i + 1}. {team}</span>
            <b>{points} pts</b>
          </p>
        ))}
      </section>

      <section className={card}>
        <h2 className="font-semibold">Recent results</h2>
        {RESULTS.map(([date, score, kind]) => (
          <div key={date} className="mt-2">
            <p className="font-medium">{score}</p>
            <p className="text-xs opacity-60">{date} &middot; {kind}</p>
          </div>
        ))}
      </section>

      <p className="text-xs opacity-60">
        KapiiraIQ is not affiliated with CAF or FUFA. 18+. Statistical estimates, not betting advice.
      </p>
    </main>
  );
}
