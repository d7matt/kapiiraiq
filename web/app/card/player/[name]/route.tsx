import { card } from "@/lib/card";
import { read } from "@/lib/preview";

type Row = { nickname: string; played: number; points: number; model_points: number };

export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const nickname = decodeURIComponent(name);
  if (!/^[A-Za-z0-9_ ]{3,20}$/.test(nickname)) return new Response("Not found", { status: 404 });
  // Numbers come from the leaderboard, never from the link, so a card cannot be faked by editing it.
  const [row] = await read<Row>(`leaderboard?select=*&nickname=eq.${encodeURIComponent(nickname)}`);
  if (!row) return new Response("Not found", { status: 404 });

  const ahead = row.points - row.model_points;
  return card({
    top: "Beat the Model",
    title: [row.nickname],
    note: ahead > 0 ? `${ahead} points ahead of the model` : ahead < 0 ? `${-ahead} points behind the model` : "Level with the model",
    boxes: [
      { label: "Me", value: String(row.points), strong: ahead >= 0 },
      { label: "Model", value: String(row.model_points), strong: ahead < 0 },
      { label: "Matches", value: String(row.played), strong: false },
    ],
    bottom: "Can you beat me? kapiiraiq.vercel.app/play",
  });
}
