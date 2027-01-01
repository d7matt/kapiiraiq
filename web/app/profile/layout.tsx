import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Profile",
  description: "Your KapiiraIQ nickname, points, feedback and account settings.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
