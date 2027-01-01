import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Match filters",
  description: "Filter upcoming matches by market and probability.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
