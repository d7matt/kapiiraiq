import { card } from "@/lib/card";
import { LEAGUES, Match, read, short } from "@/lib/preview";

type Row = { p_home: number; p_draw: number; p_away: number; matches: Match };

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) return new Response("Not found", { status: 404 });
  const [row] = await read<Row>(`predictions?select=p_home,p_draw,p_away,matches!inner(*)&match_id=eq.${id}`);
  if (!row) return new Response("Not found", { status: 404 });

  const m = row.matches;
  const values = [row.p_home, row.p_draw, row.p_away];
  const best = Math.max(...values);
  const done = m.status === "FINISHED" && m.home_goals !== null && m.away_goals !== null;
  const happened = !done ? null : m.home_goals! > m.away_goals! ? 0 : m.home_goals === m.away_goals ? 1 : 2;
  const time = new Date(m.kickoff_utc).toLocaleString("en-GB", {
    timeZone: "Africa/Kampala", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
  });

  return card({
    top: `${LEAGUES[m.competition]} - ${time}`,
    title: done
      ? [`${short(m.home_team)} ${m.home_goals}`, `${short(m.away_team)} ${m.away_goals}`]
      : [short(m.home_team), `v ${short(m.away_team)}`],
    note: happened === null
      ? "What the model says"
      : values[happened] >= best ? "Model's top pick: HIT" : "Model's top pick: MISS",
    boxes: ["Home", "Draw", "Away"].map((label, i) => ({
      label, value: `${Math.round(values[i] * 100)}%`, strong: values[i] === best,
    })),
    bottom: "Make your pick: kapiiraiq.vercel.app/play",
  });
}
