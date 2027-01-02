import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What KapiiraIQ stores about you and how to delete it.",
};

export default function Privacy() {
  const h = "pt-2 text-base font-semibold";
  return (
    <main className="mx-auto max-w-xl space-y-3 px-4 py-5 text-sm">
      <a href="/" className="font-semibold text-emerald-600">&larr; Back</a>
      <h1 className="text-2xl font-bold">Privacy</h1>
      <p className="opacity-60">Last updated 1 January 2027. You can read predictions without an account.</p>

      <h2 className={h}>Google sign-in</h2>
      <p>If you sign in, we receive your name, email address and profile picture from Google.</p>

      <h2 className={h}>What we store</h2>
      <p>Your account details, nickname, match picks, favourite teams, friend leagues and any feedback you send.</p>
      <p>Your browser also keeps your sign-in, language, light or dark choice, favourite teams and any league invite code.</p>

      <h2 className={h}>Match alerts</h2>
      <p>If you turn alerts on, we store the push address and keys your browser gives us, and a record of alerts already sent. Your browser&apos;s push service delivers them. Signing out turns alerts off on that phone.</p>

      <h2 className={h}>Who can see it</h2>
      <p>Your nickname, points and streak are public. Your picks are also added to your favourite club&apos;s totals in Fan Wars, shown only for clubs with at least 3 fans. We do not sell your information.</p>
      <p>Our data is hosted by Supabase and the site by Vercel. These services may process it outside Uganda.</p>

      <h2 className={h}>League players</h2>
      <p>League admins add players&apos; names, teams, intake years, goals and cards, which are public. A photo is added only when the admin confirms the player agreed. Ask your league admin to correct or remove your details.</p>

      <h2 className={h}>Deleting your account</h2>
      <p>Open your <a className="underline" href="/profile">profile</a> and choose &quot;Delete my account&quot;. This removes your account, nickname, picks, favourite teams, alert settings and any friend leagues you created.</p>
      <p>Feedback you sent is kept, but no longer linked to your account.</p>
    </main>
  );
}
