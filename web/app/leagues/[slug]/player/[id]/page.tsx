import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { playerRecord } from "@/lib/player";
import ShareCard from "../../../../ShareCard";

type Props = { params: Promise<{ slug: string; id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const record = await playerRecord((await params).id);
  return { title: record ? `${record.player.name}, ${record.league.name}` : "Player" };
}

export default async function PlayerPage({ params }: Props) {
  const { slug, id } = await params;
  const record = await playerRecord(id);
  if (!record || record.league.slug !== slug) notFound();
  const { player, team, league, seasons, photo } = record;

  return (
    <main className="mx-auto max-w-xl space-y-3 px-4 py-5 text-sm">
      <a href={`/leagues/${slug}`} className="font-semibold text-emerald-600">&larr; {league.name}</a>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {photo && <img src={photo} alt={player.name} className="w-40 rounded-2xl" />}
      <h1 className="text-2xl font-bold">{player.name}</h1>
      <p className="opacity-70">{team.name}{player.intake && ` - intake ${player.intake}`}</p>
      {seasons.length === 0 && <p>No goals, cards or awards recorded yet.</p>}
      {seasons.map((s) => (
        <p key={s.season} className="rounded-2xl border border-current/10 p-4">
          <b>{s.season}</b>: {s.goals} goals, {s.potm} Player of the Match, {s.yellow} yellow, {s.red} red
        </p>
      ))}
      <ShareCard count={league.id} src={`/card/alumni/${player.id}`} text={`${player.name}, ${league.name}`} />
    </main>
  );
}
