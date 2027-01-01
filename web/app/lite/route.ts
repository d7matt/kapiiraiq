// A very small page with no scripts, for people saving data.
import { LEAGUES, Match, read, short } from "@/lib/preview";

export const dynamic = "force-dynamic";

type Row = { kickoff_utc: string; p_home: number; p_draw: number; p_away: number; matches: Match };

const safe = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const pct = (v: number) => Math.round(v * 100);

export async function GET() {
  const rows = await read<Row>(
    `predictions?select=kickoff_utc,p_home,p_draw,p_away,matches!inner(*)&kickoff_utc=gt.${new Date().toISOString().slice(0, 16)}Z` +
      "&matches.status=in.(SCHEDULED,TIMED)&order=kickoff_utc&limit=40",
  );
  const items = rows.map((r) => {
    const time = new Date(r.kickoff_utc).toLocaleString("en-GB", {
      timeZone: "Africa/Kampala", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
    });
    return `<p><b>${safe(short(r.matches.home_team))} v ${safe(short(r.matches.away_team))}</b><br>` +
      `${time} - ${LEAGUES[r.matches.competition]}<br>` +
      `Home ${pct(r.p_home)}% - Draw ${pct(r.p_draw)}% - Away ${pct(r.p_away)}%</p>`;
  });
  const html =
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    "<title>KapiiraIQ Lite</title>" +
    "<style>:root{color-scheme:light dark}body{font:16px sans-serif;max-width:30em;margin:auto;padding:12px}</style>" +
    "<h1>KapiiraIQ Lite</h1>" +
    (items.join("") || "<p>No published predictions for upcoming matches.</p>") +
    '<p><a href="/">Full site</a><p><small>18+. Statistical estimates, not betting advice.</small>';
  return new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=300, s-maxage=300" },
  });
}
