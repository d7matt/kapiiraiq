import { card } from "@/lib/card";
import { playerRecord } from "@/lib/player";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const record = await playerRecord((await params).id);
  if (!record) return new Response("Not found", { status: 404 });
  const { player, team, league, seasons, photo } = record;
  const s = seasons[0];

  return card({
    top: `${league.name}${s ? ` - ${s.season} season` : ""}`,
    title: [player.name],
    note: `${team.name}${player.intake ? ` - intake ${player.intake}` : ""}`,
    boxes: [
      { label: "Goals", value: String(s?.goals ?? 0), strong: true },
      { label: "Best player", value: String(s?.potm ?? 0), strong: false },
      { label: "Cards", value: String((s?.yellow ?? 0) + (s?.red ?? 0)), strong: false },
    ],
    bottom: `kapiiraiq.vercel.app/leagues/${league.slug}`,
    photo, logo: league.sponsor_logo, footer: "Powered by KapiiraIQ",
  });
}
