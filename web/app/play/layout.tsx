import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Beat the Model",
  description: "Pick football results before kickoff and compare your points with the model. No money.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
