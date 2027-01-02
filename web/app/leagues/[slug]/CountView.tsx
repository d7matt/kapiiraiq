"use client";
import { useEffect } from "react";
import { db } from "@/lib/db";

// Counts a visit once per browser tab session.
export default function CountView({ league }: { league: number }) {
  useEffect(() => {
    const key = `kq-seen-${league}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {}
    db.rpc("al_count", { league, what: "view" }).then(() => {});
  }, [league]);
  return null;
}
