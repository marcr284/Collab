# Collab

Many AI models, one workspace. Chat, Compare, Council and Auto-route across 300+ models through one OpenRouter key.

## Stack
- Next.js 15 (App Router) on Vercel
- Supabase: email magic-link sign-in and saved history (row-level security, every row owned by its user)
- OpenRouter: all model calls go through `/api/chat` on the server, so the key never reaches the browser

## Environment variables (Vercel → Project → Settings → Environment Variables)
| Name | Where it comes from |
|---|---|
| `OPENROUTER_API_KEY` | openrouter.ai/keys (server-only, never `NEXT_PUBLIC_`) |
| `ALLOWED_EMAILS` | Comma-separated emails allowed to sign in |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase publishable / anon key (safe in the browser; RLS protects data) |

## Supabase auth settings
Authentication → URL Configuration: set **Site URL** to the Vercel URL and add `https://<your-domain>/auth/callback` to **Redirect URLs**.

## Database
`supabase/migrations/001_collab_init.sql` creates `conversations`, `messages`, `settings` with RLS.

## Local development
```bash
cp .env.example .env.local   # fill in values
npm install
npm run dev
```

## Roadmap
- Phase 3: Orchestrator (multi-step plans across models), Playground (temperature, templates, raw requests)
