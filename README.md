# Cine-Verse

Cine-Verse is an open-source, global media discovery and watchlist platform for movies, TV, regional dramas, and anime. It is designed to run on free tiers and keeps all upstream API credentials inside Supabase Edge Functions.

## Phase 1A scope

- Five explicit priority ranks (Rank 1 is highest; Rank 5 is a non-decaying backlog).
- Supabase Postgres catalog, RLS-protected user data, and security-definer watchlist RPCs.
- TMDB and AniList access exclusively through Edge Functions, including deterministic series-level anime deduplication.
- React authentication, onboarding, search, and a responsive basic watchlist.

Kanban drag-and-drop, automatic decay jobs, playback integrations, notifications, and other later-phase experiences are intentionally not included.

## Monorepo

```text
apps/web/              React + Vite client
packages/contracts/    Framework-independent DTOs and rank rules
supabase/migrations/   Ordered PostgreSQL schema and security migrations
supabase/functions/    Deno Edge Functions and shared upstream adapters
```

## Local setup

Prerequisites: Node.js 20.19+, pnpm 10, and the Supabase CLI for local database/API emulation.

```sh
pnpm install
cp .env.example apps/web/.env.local
supabase start
supabase db reset
supabase functions serve --no-verify-jwt
pnpm --filter @cine-verse/web dev
```

Copy `.env.example` values into the appropriate local environment. TMDB credentials must only be configured as Edge Function secrets. The browser receives only the Supabase URL and anon/publishable key. Never commit `.env` files.

## Verification

```sh
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

Database tests use the Supabase local Postgres instance; no production project is required.

## Priority semantics

| Rank | Meaning | Default decay |
| --- | --- | --- |
| 1 | Must-Watch Now | 14 days |
| 2 | Highly Anticipated | 30 days |
| 3 | Normal | 60 days |
| 4 | Low Priority | 90 days |
| 5 | Backlog / Maybe | Never |

Users may customize decay to 1–365 days for Ranks 1–4. Rank 5 always has `NULL` decay fields. When decay occurs, **priority drops** (the numeric rank increases).

## Attribution

This product uses the TMDB API but is not endorsed or certified by TMDB. Anime metadata is provided by AniList. Streaming availability is informational and does not provide or embed copyrighted video.

## License

MIT
