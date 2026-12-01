# Campus Sim Rank

A live leaderboard of the browser games that turn a university campus into a playable 3D world.

Next.js 16 (App Router, Cache Components) + Tailwind 4 + Supabase (Postgres, Auth, Realtime). No other services.

## Setup

1. Create a Supabase project.
2. SQL editor: run the files in `supabase/migrations/` in order (or `supabase db push`).
3. Add your admin email(s): `insert into public.admins (email) values ('you@example.com');`
4. Auth → Providers: enable **Google** and **GitHub** (client ID + secret from each OAuth app).
   - OAuth app callback URL: `https://<project-ref>.supabase.co/auth/v1/callback`
5. Auth → URL Configuration: Site URL = your Vercel URL; add `https://<your-domain>/auth/callback` and `http://localhost:3000/auth/callback` to Redirect URLs.
6. Copy `.env.example` to `.env.local` and fill in the two values. Set the same two in Vercel.

```bash
pnpm install
pnpm dev     # http://localhost:3000
pnpm test    # URL normalization tests
```

Without env vars the page still renders the verified seed list read-only.

## How it works

- `sims.score` is a materialized `count(votes)`, kept exact by a trigger on `votes`. The `sim_scores` view gives the same number computed live.
- Realtime streams `sims` row changes, so counts, ranks and new submissions update for every viewer; rows slide to their new place (FLIP, off under reduced motion).
- Votes go straight from the browser to Postgres under RLS, applied optimistically and rolled back on error. Signed out, a vote is stashed in localStorage, a sign-in popup opens, and the vote lands as soon as the session arrives.
- Submit: a server action normalizes the URL (https, lowercase host, no hash, no `utm_*`/`fbclid`/`ref`… params, no trailing slash), follows redirects on public hosts only, rejects dead links and duplicates, reads `<title>`, `og:image` and `twitter:creator`, and inserts as the signed-in user.
- School logos: each sim stores the school's official domain (`school_domain`); the row shows its favicon. New submissions resolve it from the school name via Wikipedia → Wikidata (official website).
- Moderation: admins (emails in `public.admins`) can `update sims set hidden = true where …` from the SQL editor or the API.
