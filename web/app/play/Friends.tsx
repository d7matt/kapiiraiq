"use client";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useState } from "react";

type Group = { code: string; name: string; board: { nickname: string; points: number }[] };

export default function Friends({ db }: { db: SupabaseClient }) {
  const [groups, setGroups] = useState<Group[]>([]);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    const { data } = await db.rpc("my_groups");
    const list = (data ?? []) as { code: string; name: string }[];
    setGroups(await Promise.all(list.map(async (g) => ({
      ...g,
      board: (await db.rpc("group_board", { group_code: g.code })).data ?? [],
    }))));
  }, [db]);

  useEffect(() => {
    const invite = localStorage.getItem("invite");
    (async () => {
      if (invite) await db.rpc("join_group", { group_code: invite });
      localStorage.removeItem("invite");
      await load();
    })();
  }, [db, load]);

  async function create() {
    const { error } = await db.rpc("create_group", { group_name: name });
    setMessage(error ? "Use a name of 3-30 characters." : "");
    if (!error) {
      setName("");
      load();
    }
  }

  const card = "rounded-2xl border border-current/10 bg-current/[0.03] p-4";

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Friend leagues</h2>
      {groups.map((g) => (
        <div key={g.code} className={card}>
          <p className="font-semibold">{g.name}</p>
          {g.board.map((row, i) => (
            <p key={row.nickname} className="flex justify-between text-sm">
              <span>{i + 1}. {row.nickname}</span>
              <b>{row.points} pts</b>
            </p>
          ))}
          <a
            className="mt-2 inline-block text-sm font-semibold text-emerald-600"
            href={`https://wa.me/?text=${encodeURIComponent(
              `Join my KapiiraIQ league "${g.name}": https://kapiiraiq.vercel.app/play?group=${g.code}`,
            )}`}
          >
            Invite on WhatsApp &rarr;
          </a>
        </div>
      ))}
      <div className={card}>
        <input
          className="w-full rounded-lg border border-current/20 bg-transparent p-2 text-sm"
          placeholder="New league name" value={name} maxLength={30}
          onChange={(e) => setName(e.target.value)}
        />
        <button className="mt-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white" onClick={create}>
          Create league
        </button>
        {message && <p className="mt-1 text-sm text-red-600">{message}</p>}
      </div>
    </section>
  );
}
