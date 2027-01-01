"use client";
import { useSyncExternalStore } from "react";

const subscribe = (notify: () => void) => {
  window.addEventListener("theme", notify);
  return () => window.removeEventListener("theme", notify);
};

export default function ThemeToggle() {
  const theme = useSyncExternalStore(
    subscribe, () => document.documentElement.dataset.theme ?? "dark", () => "dark",
  );
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button
      aria-label={`Switch to ${next} mode`}
      className="mr-1 rounded-full border border-current/15 px-2 py-1.5 text-xs"
      onClick={() => {
        document.documentElement.dataset.theme = next;
        localStorage.setItem("theme", next);
        window.dispatchEvent(new Event("theme"));
      }}
    >
      {theme === "dark" ? <>&#9728;&#65038;</> : <>&#9790;&#65038;</>}
    </button>
  );
}
