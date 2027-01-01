"use client";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useState } from "react";

type Row = { nickname: string; week_points: number; streak: number };

export default function Weekly({ db, nickname }: { db: SupabaseClient; nickname: string | null }) {
  const [rows, setRows] = useState<Row[]>([]);
  useEffect(() => {
    db.from("weekly").select("*").order("week_points", { ascending: false }).limit(1000)
      .then(({ data }) => setRows(data ?? []));
  }, [db]);
  const mine = rows.find((r) => r.nickname === nickname);
  const leader = rows[0]?.week_points > 0 ? rows[0] : null;
  const hot = [...rows].sort((a, b) => b.streak - a.streak)[0];

  async function share(row: Row) {
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1920;
    const c = canvas.getContext("2d")!;
    c.fillStyle = "#07080b";
    c.fillRect(0, 0, 1080, 1920);
    c.textAlign = "center";
    const line = (text: string, y: number, size: number, color = "#f4f4f5") => {
      c.fillStyle = color;
      c.font = `bold ${size}px sans-serif`;
      c.fillText(text, 540, y, 980);
    };
    line("KapiiraIQ", 300, 90, "#b4f22a");
    line(row.nickname, 620, 80);
    line(`${row.week_points}`, 960, 300, "#b4f22a");
    line("points this week", 1070, 60);
    line(`Streak: ${row.streak} correct in a row`, 1300, 60);
    line("Can you beat me?", 1580, 70);
    line("kapiiraiq.vercel.app/play", 1700, 50, "#b4f22a");
    canvas.toBlob((blob) => {
      if (!blob) return;
      const file = new File([blob], "kapiiraiq.png", { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        navigator.share({ files: [file] }).catch(() => {});
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = file.name;
        a.click();
      }
    });
  }

  return (
    <section className="rounded-2xl border border-current/10 p-4 text-sm">
      <h2 className="font-semibold">This week</h2>
      <p>{leader ? `Leader: ${leader.nickname}, ${leader.week_points} pts` : "No points yet this week."}</p>
      {hot?.streak > 1 && <p>Longest streak: {hot.nickname}, {hot.streak} in a row</p>}
      {mine && (
        <>
          <p className="mt-1">You: {mine.week_points} pts, streak {mine.streak}</p>
          <button className="mt-2 rounded-xl bg-emerald-600 px-4 py-2 font-semibold text-white" onClick={() => share(mine)}>
            Share my card
          </button>
        </>
      )}
    </section>
  );
}
