"use client";
import { useState } from "react";
import { db } from "@/lib/db";
import Spinner from "./Spinner";

// Two steps: the picture is only downloaded when asked for, and phones
// allow sharing only straight after a tap.
export default function ShareCard({ src, text, count }: { src: string; text: string; count?: number }) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [status, setStatus] = useState("");

  async function make() {
    setStatus("Making the card...");
    try {
      const response = await fetch(src);
      if (!response.ok) throw new Error();
      const blob = await response.blob();
      setFile(new File([blob], "kapiiraiq.png", { type: "image/png" }));
      setPreview(URL.createObjectURL(blob));
      setStatus("");
    } catch {
      setStatus("Could not make the card. Try again.");
    }
  }

  async function share() {
    if (count) db.rpc("al_count", { league: count, what: "share" }).then(() => {});
    if (!file || !navigator.canShare?.({ files: [file] })) {
      return setStatus("Sharing is not supported here. Save the picture, then attach it in WhatsApp.");
    }
    try {
      await navigator.share({ files: [file], text });
    } catch {
      // The person closed the share sheet.
    }
  }

  const button = "w-full rounded-xl bg-emerald-600 py-2 text-center text-sm font-semibold text-white";
  return (
    <div id="share" className="mt-3 space-y-2">
      {!preview ? (
        <button className={button} onClick={make}>{src.includes("/standings/") ? "Share the table" : src.includes("/potm/") ? "Player of the Match card" : "Make a share card"}</button>
      ) : (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview} alt={text} className="w-full rounded-2xl" />
          <button className={button} onClick={share}>Share to WhatsApp</button>
          <a className="block text-center text-sm underline" href={preview} download="kapiiraiq.png">Save picture</a>
        </>
      )}
      {status === "Making the card..." ? <Spinner text={status} /> : status && <p className="text-sm">{status}</p>}
    </div>
  );
}
