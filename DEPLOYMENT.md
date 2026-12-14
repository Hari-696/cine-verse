# Cloud Deployment Guide

Deploy Cine-Verse to Supabase Cloud + Vercel using only free-tier services.

## Prerequisites

- A [Supabase](https://supabase.com) account (free tier)
- A [Vercel](https://vercel.com) account (free tier)
- A [TMDB](https://www.themoviedb.org/settings/api) API read access token (free)
- The [Supabase CLI](https://supabase.com/docs/guides/cli) installed locally

## 1. Link and push migrations to Supabase Cloud

From the repository root:

```sh
# Log in to Supabase CLI
supabase login

# Link your local project to a Supabase Cloud project
supabase link --project-ref <your-project-ref>

# Push all migrations (00001–00011) to the remote database
supabase db push
```

This creates all tables, RLS policies, caller-scoped RPCs, and the `origin_countries` column on `media_items`.

## 2. Set Edge Function secrets and deploy functions

Edge Functions require these secrets (never commit them):

```sh
supabase secrets set TMDB_API_READ_ACCESS_TOKEN=your_tmdb_token
supabase secrets set SUPABASE_URL=https://your-project-ref.supabase.co
supabase secrets set SUPABASE_ANON_KEY=your_anon_public_key
supabase secrets set SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
supabase secrets set APP_ORIGIN=https://your-app.vercel.app
supabase secrets set ANILIST_API_URL=https://graphql.anilist.co
```

Then deploy all Edge Functions:

```sh
supabase functions deploy
```

The functions read `APP_ORIGIN` (comma-separated) for CORS. It defaults to `http://localhost:5173` when unset.

## 3. Configure Auth in the Supabase Dashboard

In the [Supabase Dashboard](https://app.supabase.com), go to **Authentication > Settings**:

- **Site URL**: `https://your-app.vercel.app`
- **Additional Redirect URLs**: `https://your-app.vercel.app`, `https://your-app.vercel.app/auth`
- Enable email confirmations if desired (local config has them disabled)

## 4. Deploy the frontend to Vercel

Connect your GitHub repo to Vercel, then configure:

| Setting | Value |
|---|---|
| Framework preset | Vite |
| Root directory | `apps/web` |
| Build command | `pnpm build` |
| Output directory | `apps/web/dist` |
| Install command | `pnpm install` |

Add these environment variables in Vercel (project settings > Environment Variables):

| Variable | Value |
|---|---|
| `VITE_SUPABASE_URL` | `https://your-project-ref.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | your anon public key |

Redeploy on every push to `main`. The `vercel.json` SPA fallback ensures client-side routes (`/watchlist`, `/title/:id`, `/settings`) never 404 on refresh.

## 5. Verify

- Open your Vercel URL and complete onboarding.
- Confirm search, watchlist, and map pages load.
- Confirm Edge Functions respond (check the Supabase Dashboard > Edge Functions > Logs).
- Confirm the `APP_ORIGIN` secret matches your Vercel URL exactly (no trailing slash).

## Free-tier notes

- Supabase free tier includes 500 MB database, 2 GB bandwidth, and Edge Function invocations.
- Vercel free tier includes hobby deployments with custom domains.
- TMDB and AniList are free APIs accessed only through Edge Functions (never from the browser).
- No paid services, DRM, or heavy Node SDKs are used.
