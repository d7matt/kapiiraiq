import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "My Teams",
  description: "Follow your favourite teams and turn on match alerts.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
