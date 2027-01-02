"use client";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { db } from "@/lib/db";

export default function Photos() {
  const { slug } = useParams<{ slug: string }>();
  const [league, setLeague] = useState<number | null>(null);
  const [players, setPlayers] = useState<{ id: number; name: string }[]>([]);
  const [have, setHave] = useState<number[]>([]);
  const [player, setPlayer] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    const found = (await db.from("al_leagues").select("id").eq("slug", slug).maybeSingle()).data;
    if (!found || (await db.rpc("al_is_admin", { league: found.id })).data !== true) {
      return setNote("Sign in as this league's admin first.");
    }
    setLeague(found.id);
    setPlayers((await db.from("al_players").select("id,name").eq("league_id", found.id).order("name")).data ?? []);
    setHave(((await db.from("al_photos").select("player_id").eq("league_id", found.id)).data ?? []).map((r) => r.player_id));
  }, [slug]);
  useEffect(() => {
    load();
  }, [load]);

  // Crops to a small square so that it costs little data.
  async function upload(file: File) {
    const image = await createImageBitmap(file);
    const side = Math.min(image.width, image.height);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 320;
    canvas.getContext("2d")!.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 320, 320);
    const row = { photo: canvas.toDataURL("image/jpeg", 0.75), consented: true };
    const id = Number(player);
    const { error } = have.includes(id)
      ? await db.from("al_photos").update(row).eq("player_id", id)
      : await db.from("al_photos").insert({ ...row, player_id: id, league_id: league });
    setNote(error ? error.message : "Photo saved.");
    setAgreed(false);
    load();
  }

  if (!league) return <main className="p-4">{note || "Loading..."}</main>;
  const input = "w-full rounded-lg border border-current/20 bg-background p-2";
  return (
    <main className="mx-auto max-w-xl space-y-3 px-4 py-5 text-sm">
      <a href={`/leagues/${slug}/admin`} className="font-semibold text-emerald-600">&larr; Admin</a>
      <h1 className="text-xl font-bold">Player photos</h1>
      <p className="font-semibold">{note}</p>
      <select aria-label="Player" className={input} value={player} onChange={(e) => { setPlayer(e.target.value); setAgreed(false); }}>
        <option value="">Choose a player</option>
        {players.map((p) => <option key={p.id} value={p.id}>{p.name}{have.includes(p.id) ? " (has photo)" : ""}</option>)}
      </select>
      <label className="flex gap-2">
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
        This player is 18 or older and agreed that their photo is public and shareable.
      </label>
      {player && agreed && (
        <input type="file" accept="image/*" aria-label="Photo" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      )}
      {have.includes(Number(player)) && (
        <button className="block text-red-600 underline" onClick={async () => {
          const { error } = await db.from("al_photos").delete().eq("player_id", Number(player));
          setNote(error ? error.message : "Photo removed. Public pages update within 10 minutes.");
          load();
        }}>Remove this photo</button>
      )}
    </main>
  );
}
