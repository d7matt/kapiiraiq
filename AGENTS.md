# KapiiraIQ

Football match intelligence for users in Uganda (18+). No betting, no stakes, no bookmaker links or ads.

## Stack
- `pipeline/`: Python 3.11+. Fetches data and runs the model. Scheduled with GitHub Actions.
- `web/`: Next.js + TypeScript PWA on Vercel (not started yet). Keep it portable: no Vercel-only services.
- `supabase/migrations/`: all database changes, as SQL files.
- Data: football-data.org v4 (10 requests/minute on the free tier).

## Rules
- One small task at a time. Show a plan before editing.
- Secrets live only in `.env` (gitignored) and host/GitHub secret settings. Never print, log or commit them.
- The Supabase secret (service_role) key is server-side only, never in `web/` client code.
- Every table has row-level security enabled.
- Probabilities come from the statistical model, never from an LLM.
- A published prediction is never edited or deleted, and is timestamped before kickoff.
- Say "model expected goals", not "xG".
- Store times in UTC; display in Africa/Kampala.
- Add tests for model maths and payment logic.
- Do not add dependencies or features that were not asked for.
