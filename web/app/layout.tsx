import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "KapiiraIQ",
  description: "Premier League match probabilities with a public track record.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
