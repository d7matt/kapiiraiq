"use client";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { db } from "@/lib/db";

type Stat = { day: string; kind: "view" | "share"; n: number };

export default function Report() {
  const { slug } = useParams<{ slug: string }>();
  const [stats, setStats] = useState<Stat[] | null>(null);
  const [name, setName] = useState("");
  const [note, setNote] = useState("Loading...");

  useEffect(() => {
    (async () => {
      const league = (await db.from("al_leagues").select("id,name,sponsor").eq("slug", slug).maybeSingle()).data;
      if (!league || (await db.rpc("al_is_admin", { league: league.id })).data !== true) {
        return setNote("Sign in as this league's admin first.");
      }
      setName(league.sponsor ? `${league.name}, sponsored by ${league.sponsor}` : league.name);
      const { data, error } = await db.from("al_stats").select("day,kind,n").eq("league_id", league.id).order("day");
      if (error) return setNote(error.message);
      setStats(data);
    })();
  }, [slug]);

  if (!stats) return <main className="p-4">{note}</main>;
  const months = [...new Set(stats.map((s) => s.day.slice(0, 7)))].reverse();
  const sum = (month: string, kind: Stat["kind"]) =>
    stats.filter((s) => s.day.startsWith(month) && s.kind === kind).reduce((total, s) => total + s.n, 0);

  return (
    <main className="mx-auto max-w-xl space-y-3 px-4 py-5 text-sm">
      <a href={`/leagues/${slug}/admin`} className="font-semibold text-emerald-600">&larr; Admin</a>
      <h1 className="text-xl font-bold">Sponsor report</h1>
      <p>{name}</p>
      <table className="w-full tabular-nums">
        <thead className="text-xs opacity-60">
          <tr className="text-right"><th className="text-left">Month</th><th>League page visits</th><th>Share taps</th></tr>
        </thead>
        <tbody>
          {["", ...months].map((m) => (
            <tr key={m} className="border-t border-current/10 text-right">
              <td className="py-1 text-left">{m || "All time"}</td><td>{sum(m, "view")}</td><td>{sum(m, "share")}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-xs opacity-60">
        Visits are counted once per browser session and are not unique people. A share tap does not prove the card was sent,
        and views of a WhatsApp status cannot be counted.
      </p>
    </main>
  );
}
