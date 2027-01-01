"use client";
import { useEffect, useState } from "react";
import { db } from "@/lib/db";

export default function AccountButton() {
  const [name, setName] = useState("");
  useEffect(() => {
    db.auth.getSession().then(({ data }) =>
      setName(data.session?.user.user_metadata.full_name?.split(" ")[0] ?? ""),
    );
  }, []);
  return (
    <a href="/profile" className="rounded-full border border-current/15 px-3 py-1.5 text-sm font-semibold">
      {name || "Sign in"}
    </a>
  );
}
