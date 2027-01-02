"use client";
import { useParams, usePathname } from "next/navigation";

const TABS = [["", "Results"], ["/manage", "Check-in and edit"], ["/knockouts", "Knockouts"], ["/officials", "Officials"],
  ["/photos", "Photos"], ["/report", "Sponsor report"]];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { slug } = useParams<{ slug: string }>();
  const path = usePathname();
  const base = `/leagues/${slug}/admin`;
  const tab = "shrink-0 rounded-full border px-4 py-2 text-sm font-semibold";
  return (
    <>
      <nav aria-label="League admin" className="mx-auto flex max-w-xl gap-2 overflow-x-auto px-4 pt-3">
        {TABS.map(([end, label]) => (
          <a key={label} href={base + end} aria-current={path === base + end ? "page" : undefined}
            className={`${tab} ${path === base + end ? "border-emerald-600 bg-emerald-600 text-white" : "border-current/15"}`}>
            {label}
          </a>
        ))}
        <a href={`/leagues/${slug}/score`} className={`${tab} border-current/15`}>Score entry</a>
        <a href={`/leagues/${slug}`} className={`${tab} border-current/15`}>View league</a>
      </nav>
      {children}
    </>
  );
}
