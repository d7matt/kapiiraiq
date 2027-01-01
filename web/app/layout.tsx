import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://kapiiraiq.vercel.app"),
  title: { default: "KapiiraIQ", template: "%s | KapiiraIQ" },
  description: "Football match probabilities for the Premier League, Champions League, La Liga, Serie A, Bundesliga and Ligue 1, with a public track record.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: "try{var t=localStorage.getItem('theme');if(t)document.documentElement.dataset.theme=t}catch(e){}" }} />
      </head>
      <body className="antialiased">{children}<p style={{ textAlign: "center", fontSize: 12, opacity: 0.7, padding: "8px 16px 96px" }}>Football data provided by the Football-Data.org API</p>
      </body>
    </html>
  );
}


