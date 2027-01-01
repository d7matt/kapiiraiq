"use client";
import { useSyncExternalStore } from "react";
import ThemeToggle from "./ThemeToggle";

// Draft translations: have a fluent speaker check and edit these.
const LUGANDA: Record<string, string> = {
  "Home": "Awaka",
  "Draw": "Maliri",
  "Away": "Abagenyi",
  "Predictions": "Ebiteeberezo",
  "Fixtures": "Emipiira egijja",
  "Results": "Ebivuddemu",
  "My Teams": "Ttiimu zange",
  "Beat the Model": "Wangula Model",
  "Coming up": "Egiddako",
  "All markets": "Akatale koona",
  "disclaimer": "18+. Bino biteeberezo ebyesigamye ku kubala, si magezi ga kusiba. Tewali kikakasibwa.",
};
const ENGLISH: Record<string, string> = {
  disclaimer: "18+. Statistical estimates, not betting advice. No outcome is guaranteed.",
};

const subscribe = (notify: () => void) => {
  window.addEventListener("lang", notify);
  return () => window.removeEventListener("lang", notify);
};
const useLang = () =>
  useSyncExternalStore(subscribe, () => localStorage.getItem("lang") ?? "en", () => "en");

export function T({ k }: { k: string }) {
  const lang = useLang();
  return <>{(lang === "lg" ? LUGANDA[k] : ENGLISH[k]) ?? k}</>;
}

export function LangToggle() {
  const lang = useLang();
  return (
    <>
      <ThemeToggle />
      <button
      aria-label="Switch language"
      className="rounded-full border border-current/15 px-2 py-1.5 text-xs font-semibold"
      onClick={() => {
        localStorage.setItem("lang", lang === "lg" ? "en" : "lg");
        window.dispatchEvent(new Event("lang"));
      }}
    >
      <span className={lang === "lg" ? "opacity-40" : ""}>ENG</span>
      {" / "}
      <span className={lang === "lg" ? "" : "opacity-40"}>LUG</span>
    </button>
    </>
  );
}

