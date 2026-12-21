# Cine-Verse Agent Guide

## Keeping This File Current

- Active user instructions always take precedence over `AGENTS.md`.
- Whenever the user explicitly changes a core invariant, rank rule, naming convention, or workflow documented in `AGENTS.md`, update `AGENTS.md` in the same commit so future sessions stay in sync.
- Keep this guide aligned with the actual files and scripts; do not document planned features as though they already exist.

## Monorepo Layout

- `apps/web` — Vite + React + TypeScript frontend (`@cine-verse/web`). Uses TanStack Query for server state and Zustand only for UI preferences.
- `packages/contracts` — Shared TypeScript DTOs, rank constants, and runtime validators (`@cine-verse/contracts`). Rebuild this package before testing consumers; the root verification scripts do this where required.
- `supabase/migrations` and `supabase/tests` — PostgreSQL schema, RLS policies, caller-scoped RPCs, and the embedded PostgreSQL DB/RLS test suite. The migrations are currently ordered `00001` through `00012`; `tests/rls.test.mjs` runs them against PGlite with a minimal Supabase Auth fixture.
- `supabase/functions` — Deno Edge Functions: `media-search`, `media-detail`, `fcm-dispatcher`, and shared `_shared` modules. Shared normalization, upstream clients, catalog persistence, authentication, caching, native WebCrypto FCM helpers, and their Deno tests live here.
- `supabase/config.toml` and `supabase/seed.sql` — Local Supabase configuration and the small onboarding streaming-provider seed catalog.

## Core Domain Invariants

### 5-Rank Priority System

R1 is highest priority and R5 is lowest. Sort highest priority first with `rank ASC`.

| Rank | Label | Default decay |
| --- | --- | --- |
| R1 | Must-Watch Now | 14 days |
| R2 | Highly Anticipated | 30 days |
| R3 | Normal | 60 days |
| R4 | Low Priority | 90 days |
| R5 | Backlog / Maybe | Never decays; no deadline timer |

- Custom decay settings are allowed only for R1–R4 and must be whole days from 1 through 365.
- R5 is the floor: `decay_days` and `decay_due_at` must always be `NULL`.
- UI copy must say **"priority drops"**, not "rank drops", because a priority drop increases the numeric rank.

### Anime Deduplication and Search Ranking

- Preserve the undirected `PREQUEL`/`SEQUEL` component-clustering algorithm for AniList `TV`, `ONA`, and `TV_SHORT` series in `supabase/functions/_shared/normalize.ts`.
- Do not merge movies, OVAs, specials, side stories, or spin-offs into those TV-series components.
- Preserve deterministic representatives, many-to-one `anime_series_members` mappings, and conflict isolation for review.
- Preserve TMDB ↔ AniList anime movie deduplication. Movie matches must remain conservative, title/year aware, and one-to-one; keep the TMDB card and its attribution while retaining the AniList external identity.
- Preserve unified relevance + popularity ranking across TMDB movies, TMDB TV, and AniList: normalized title-match tier, log-scaled engagement, and deterministic tie-breakers.

## Architecture, Data and Security Rules

### Edge Function Isolation

- Edge Functions under `supabase/functions/` must never import files outside `supabase/functions/`; keep their runtime code and shared modules self-contained for isolated local and cloud runtimes.

### RLS via RPCs

- Keep Row Level Security enabled on all user tables.
- Protected watchlist/profile mutations go through caller-scoped PostgreSQL `SECURITY DEFINER` RPCs rather than direct client table mutations.
- RPCs must check `auth.uid()`, pin `search_path` to `pg_catalog, public`, and must not accept a caller-selected user ID.
- Preserve explicit client mutation revokes and self-scoped RLS policies. Never expose the Supabase service-role key to the browser.

### DTO Mapping

- PostgreSQL columns are `snake_case`; frontend contracts are `camelCase`.
- Always map raw Supabase rows before passing them into `@cine-verse/contracts` validators. For example, `mapProfileRow` maps `display_name` to `displayName` and `onboarding_completed_at` to `onboardingCompletedAt`.
- Apply the same explicit mapping discipline to watchlist, rank settings, providers, media summaries, and RPC responses.
- `profile.displayName` is `string | null`; validators and controlled form inputs must handle `null` correctly.

### $0 Free-Tier Constraints

- Avoid paid APIs, auto-scaling paid services, DRM-violating embeds, and heavy Node SDKs in Edge Functions.
- Keep upstream TMDB and AniList access behind Supabase Edge Functions and retain caching plus partial-failure handling.
- For future push notifications (FCM), use native Deno WebCrypto for JWT signing and the HTTP v1 API instead of the Node Firebase Admin SDK.

### UI & Form Consistency Rules

- **All dropdowns must use `<AppCombobox>`** from `@cine-verse/web/src/components/ui/combobox.tsx`. Never use native `<select>`, `CossPCombobox18`, or any other dropdown component. `<AppCombobox>` popups must use 100% opaque theme-aware classes (`bg-white text-zinc-950 border border-zinc-200 shadow-xl dark:bg-zinc-950 dark:text-zinc-50 dark:border-zinc-800`) with `z-[1000]` on the positioner (above `z-50` modals), no native side scrollbar (`[&::-webkit-scrollbar]:hidden [scrollbar-width:none]`), no clear (`×`) button, and `inputValue` reset to `""` on open.
- **All form controls must use the shared `<AppInput>` / `<AppTextarea>`** from `@cine-verse/web/src/components/ui/app-input.tsx`, which exports `APP_FORM_CONTROL`: `h-10 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900/80 px-3 py-2 text-sm leading-none text-zinc-900 dark:text-zinc-100` with consistent focus ring and disabled states. Sibling inputs, dropdowns, and form controls in the same row/section must share identical height (`h-10`), label gap (`flex flex-col gap-2` with label `text-sm font-medium leading-none`), border-radius, and dark/light surface tokens.
- **Rank badges/dots (R1–R5) must use `<RankBadge>`** which reads from `RANK_COLORS` in `@cine-verse/contracts`. Light mode uses deep `-700`/`-800` text on `-100` fill with `-300` border; dark mode uses `-300` text on translucent `-500/15` fill with `-500/30` border. Rank stripe gradients (`rank-stripe-1` through `rank-stripe-5`) follow the same hue per rank with dark-mode variants.
- **Key–value metadata boxes** (`Info` sidebar, `Details` grids in `TitleDetailTabs`, etc.) must use clear label-vs-value separation: subheadings/labels use primary text (`text-sm font-medium text-zinc-900 dark:text-zinc-100`, Title Case, no uppercase/tracking) and answers/values use muted secondary text (`text-sm text-zinc-500 dark:text-zinc-400`). Keep tight subheading-to-answer spacing (`gap-0.5` / `mt-0.5`) and wider spacing between separate items (`space-y-3` / `gap-y-4`) so each pair reads as a distinct unit.
- **Title Detail hero banners must only use native horizontal artwork** (`backdrop_path` from TMDB or `bannerImage` from Anilist) rendered with `object-cover` at `h-56 sm:h-72 md:h-80`. Never stretch vertical posters (`poster_url`) into the horizontal banner slot. When no backdrop/banner exists, render nothing (do not fall back to the poster). Title/metadata/tabs must render **below** the banner (not overlapping it), with the poster column overlapping the banner bottom edge via negative margin (`-mt-16` / `-mt-20`) and title/tabs column starting below with top padding (`pt-4` / `pt-5`). Omit metadata source pills (`TMDB` / `AniList`) from the banner; hide duplicate original titles when they match the primary title case-insensitively.
- **The floating `+` overlay button on posters must only appear on Watchlist and Home page poster cards** – never on the Title Detail page poster (which has a dedicated `+` button below the poster). Do not place `WatchlistPosterAction` on Title Detail pages.
- **Globe homepage popovers must use `<MorphingPopover>`** (`apps/web/src/components/ui/morphing-popover.tsx`, 21st.dev implementation, animated via `motion`). `PosterPopover` renders it controlled (`open`/`onOpenChange`): an invisible trigger anchors the morph origin at the dot's projected screen coordinates, and `MorphingPopoverContent` provides Escape + click-outside dismissal that funnels into `onClose` (which resumes globe rotation). Keep the viewport clamping, theme-aware glass styling (`#090B10/90` + cyan accent in dark mode; `#FAF8F5/95` in light mode), and `<Link>` navigation to `/media/:id`.
- **Pinned country polaroids on the globe must render through `react-globe.gl`'s `htmlElementsData` layer** (`htmlElement`, `htmlAltitude={0.04}`, `htmlElementVisibilityModifier` for the opacity/blur fade) – never mount a second WebGL/`cobe` canvas. globe.gl's CSS2DRenderer rewrites each element's root `transform` every frame, so tilt (`rotate(-5deg..6deg)` cycling) and hover `scale(1.08)` styling must live on an inner `.globe-polaroid-card` element; root elements need `pointer-events: auto` and a `pointerdown` `stopPropagation` so polaroid clicks are not double-handled as globe raycast clicks. Select up to 8 pins as the highest-rated dot with a valid `posterUrl` per distinct country, preferring `US`, `JP`, `IN`, `KR`, `GB`, `FR`.
- **Portaled popups/dropdowns (`<AppCombobox>`) must use `z-[1000]`** on the positioner so they render above `z-50` fixed overlay modals/dialogs. Modal overlay containers must stay at `z-50`, never `z-[100]` or higher.
- **Globe homepage HUD uses `<GlobeLiveBadge>`** (`apps/web/src/components/ui/globe-live-badge.tsx`): a pulsing red-dot "LIVE" pill (8px `#ff3b30` dot with `box-shadow: 0 0 8px`, `live-pulse` opacity keyframes in `index.css`, monospace uppercase label, hairline divider, `{count} titles` metric) rendered inside the single top HUD row of `HomePage` so it stays aligned with the corner groups and never overlaps them at any viewport width. Top-left is the sidebar trigger plus the `AbhinayamLogo` brand slot linking to `/` with `aria-label="Abhinayam home"` (same responsive brand pattern as `AppShell`; only the `variant="icon"` emblem renders below `sm` so the centered badge keeps clearance on narrow viewports, and the full `variant="full"` lockup appears from `sm` up), and top-right keeps Search + Profile. The badge receives the uncapped `media-globe` `totalCount` for the active category (falling back to the loaded dots length) plus the query's `isFetching` loading state; the count renders through `<NumberFlow>` (`@number-flow/react`) with `tabular-nums` so switching `All`/`Movies`/`Series`/`Anime` rolls the digits without layout shift. `placeholderData: keepPreviousData` keeps the globe and the badge's previous count mounted during category switches (the `…` placeholder only shows before the first data lands) instead of flashing the full-screen loader. The filter trigger lives at the left end of the bottom category dock, separated from `All`/`Movies`/`Series`/`Anime` by a hairline divider; all five dock items must stay on one unclipped row from 375px up.
- **Brand identity is `AbhinayamLogo`** (`apps/web/src/components/AbhinayamLogo.tsx`), the site-wide brand slot — never reintroduce `CineVerseLogo`/`Cine·Verse` wordmarks in UI (the old `CineVerseLogo.tsx` remains only as an unused legacy file). The component takes `variant?: "full" | "icon"`: `"icon"` is the standalone square emblem (favicon/navbar); `"full"` is the emblem + `"Abhinayam"` wordmark lockup. Design invariants: the emblem is the Concept 2 **dual-arc horizon** — a wide shallow arc beneath a narrower offset arc plus a single point of light (stroke 2.8 in a 64-unit box, round caps) — with no eyes, film reels, clapperboards, or play-triangle clichés; the wordmark sets **"Abhinayam" in Comfortaa 600** (a softly rounded geometric sans with open circular bowls, closest to Telugu script geometry), loaded as a webfont in `index.html` (`Comfortaa:wght@600`, `display=swap`). The `full` lockup is one SVG (viewBox `0 0 764 130`): the emblem scaled 1.9× on the left and a `<text>` wordmark (Comfortaa, font-size 100, 0.02em tracking, baseline y=92) on the right — the wordmark relies on the loaded webfont, so keep the `index.html` font link. Theming: light mode deep charcoal-slate ink `#1A1D24` (for `#FAF8F5` alabaster surfaces); dark mode off-white ink `#F1F5F9` with a subtle electric-cyan `#22D3EE` accent on the emblem's point of light (for `#090B10` obsidian surfaces); both variants stay crisp at 16px–32px with no `feTurbulence`/`feDisplacementMap` grain. Standalone assets: `apps/web/public/abhinayam-icon.svg` (the favicon `<link rel="icon">` in `index.html`, whose `<title>` is `Abhinayam — Your watchlist, mapped`) is the emblem alone and themes via `prefers-color-scheme`; `apps/web/public/abhinayam-logo.svg` is the full lockup with Comfortaa 600 (latin subset) embedded as a base64 woff2 so it renders identically standalone, also `prefers-color-scheme`-themed. Brand-slot wiring: `HomePage` top-left renders `variant="icon"` below `sm` and `variant="full"` from `sm` up inside the `aria-label="Abhinayam home"` link; `AppShell` renders icon-only below 420px and the full lockup from 420px up; `AuthPage` and `OnboardingPage` render the full lockup.
- **NumberTicker components use `@number-flow/react`** (`apps/web/src/components/ui/number-ticker-05.tsx` is the verbatim 21st.dev NumberTicker 05 stats counter: emerald ping dot, `NumberFlow` with `notation: "standard"`/`compactDisplay: "short"` format and `decimals` fraction digits, optional label). Any future animated stats counter should build on `NumberFlow` with `tabular-nums` rather than hand-rolled digit spans.
- **Drawers use the self-contained Base UI adapter** (`apps/web/src/components/ui/drawer.tsx`): a local `cn` (drops Base UI callback classNames), an inline `cva` `Button`, position-aware swipe-direction mapping (`bottom`→down, `top`→up, `left`→left, `right`→right), `default`/`straight`/`inset` variants, `showBar` drag handle, `showCloseButton`, snap-point pass-through (`snapPoints`, `snapToSequentialPoints`), and the drawer menu parts (checkbox/switch/radio items) built on `@base-ui/react/checkbox`, `/radio`, `/radio-group`. Never mix it with other drawer implementations; modal overlays stay at `z-50`.
- **The Country Inspector Drawer** (`apps/web/src/components/globe/CountryInspectorDrawer.tsx`) is a bottom drawer (`position="bottom"`, `showBar`, `showCloseButton`, `snapPoints={["340px", 1]}` with `snapToSequentialPoints`) opened from two triggers: clicking any country polygon on `CineGlobe` (which also dismisses any open `PosterPopover` and zooms the globe behind the drawer) and the compact `"More from {country}"` button at the bottom of `PosterPopover`. It pauses globe auto-rotation while open and resumes on any user-driven close (Escape, close button, outside press, swipe-down — all funnel through `onOpenChange(false)`). Inside: `DrawerHeader` with the country name + visible title count, compact `All`/`Movies`/`Series`/`Anime` filter pills over the country's loaded dots, and a scrollable `DrawerPanel` poster grid whose cards link straight to `/media/:id` (poster, title, year, rating, category badge). Key it by country code so the pill filter resets per country.
- **The `CineGlobe` country hover tooltip reuses the `<AnimatedTooltip>` animation language** (`apps/web/src/components/ui/animated-tooltip.tsx`, verbatim 21st.dev component adapted to `motion/react` + native `<img>`): a cursor-following `pointer-events-none` floating tooltip with the `stiffness: 260, damping: 10` spring entrance, subtle cursor-driven tilt springs (`stiffness: 100, damping: 5`), and dual bottom gradient accent lines (`via-emerald-500` + `via-sky-500`), showing the hovered country name (bold) and its live title count from the active dots. Pointer coordinates live in motion values (no globe re-renders) and the position is clamped inside the viewport; it hides immediately when no polygon is hovered, when the pointer leaves the globe container, while `PosterPopover` is open, or while the Country Inspector Drawer is open.
- **Globe HUD & filter conventions (Batch 2).** The top-right HUD slot renders `<ProfileDropdown>` (`apps/web/src/components/hud/ProfileDropdown.tsx`, Radix avatar menu, `z-[1000]` content): anonymous sessions show a "Guest Explorer / Browsing anonymously" header with a "Sign In / Create Account" (`/auth`) footer; signed-in users show displayName/email with "Sign Out". Grouped actions: My Watchlist (`/watchlist`), Browse (`/` — `/browse` is not routed yet), theme toggle (`useTheme`), Settings (`/settings`). The bottom-dock `[⧨ Filter]` button opens `<GlobeFilterDrawer>` (`apps/web/src/components/globe/GlobeFilterDrawer.tsx`, Base UI drawer, `position="left"` ≥640px / `"bottom"` below via `useSyncExternalStore` on the breakpoint media query): release-year histogram + Min/Max Year inputs (adapted from the coss price-slider pattern, no currency labels), rating dual-range slider (0–10, step 0.5, live `<output>`), country quick-facet chips derived from the loaded dots, "Reset filters", and a "Show {N} titles" apply button. Globe filter state is URL-synced through nuqs (`yearMin`, `yearMax`, `ratingMin`, `ratingMax`, `country`) via the shared `useGlobeFilterParams()` hook and applied to rendered dots with `filterDotsByGlobeFilters()` — both exported from `GlobeFilterDrawer.tsx`; full-range slider selections collapse to `null` URL params so the dock badge / `activeFilterCount` stays clean. `NuqsAdapter` (`nuqs/adapters/react-router/v7` — this is a Vite + React Router app, never `nuqs/adapters/next/*`) wraps `<Routes>` inside `BrowserRouter` in `App.tsx`. `CineGlobe` takes `externalOverlayOpen` (pauses auto-rotation while the filter drawer is open; on close, rotation resumes only when no other pause source — dot popover, inspector drawer — holds it) and `inspectorLoading` (renders `CountryDrawerSkeleton` inside `CountryInspectorDrawer`'s optional `loading` prop while globe data refetches).
- **Skeleton loading states.** `apps/web/src/components/ui/media-skeletons.tsx` exports `PosterCardSkeleton`, `CountryDrawerSkeleton`, and `TitleDetailSkeleton` (mirrors the real `/media/:id` hero + poster-overlap + tabs layout, `role="status"` + `aria-busy`). `TitlePage`'s `isLoading` branch renders `<TitleDetailSkeleton />`; new media-loading states should reuse these instead of hand-rolled pulse divs.
- **Registry component installs.** `apps/web/components.json` configures the shadcn CLI for this Tailwind v4 app (`"css": "src/index.css"`, `@/*` aliases, `rsc: false`). Vendored registry files (Dice UI data-table suite, coss `comp-*` demos, Radix wrappers under `components/ui/`) live in `src` and are typechecked/linted like app code; they carry strict-mode fixes (`exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, `@/lib/utils` `cn` imports) that must keep passing when touched. Data-table date formatting lives in `@/lib/data-table-format` (its own `formatDate(date, intlOptions)` signature) — never merge it into `@/lib/format`, whose `formatDate(value, includeYear)` signature the watchlist/title UI depends on.
- **Theme color tokens and Tailwind utilities.** Runtime color tokens (`--background`, `--foreground`, `--card`, `--border`, `--muted`, `--muted-foreground`, `--primary`, `--accent`, `--destructive`, `--ring`, chart/sidebar tokens, …) are defined in the `:root` / `.dark` blocks of `apps/web/src/index.css` and mapped to Tailwind v4 color utilities (`bg-card`, `text-muted-foreground`, `border-border`, …) through the `@theme inline { --color-*: var(--*) }` alias block there. Never declare color tokens in the plain `@theme` block: a build-time value makes Tailwind resolve the aliases statically and bake light-mode hexes into `/opacity` modifiers (e.g. `bg-card/95`), breaking dark mode. Hand-written CSS keeps using the plain tokens (`var(--border)`). Two pitfalls to avoid: (1) `text-muted` is the muted *surface* color, not a text color — muted text must use `text-muted-foreground` (a bare `text-muted` would render surface-on-surface once the token is live); (2) unlayered element resets must live inside `@layer base` (the `a { color: inherit; text-decoration: none }` link reset is there) — an unlayered rule outranks Tailwind's layered utilities and silently defeats `text-*`/`underline` utilities on links.
- **Modals and watchlist mutations must update optimistically.** Opening a modal (e.g. watchlist entry editor via `+`) must render immediately with available input data and fetch missing metadata in the background without blocking. Watchlist mutations (add, rank change, status change, episode increment, favorite toggle) must update local TanStack Query cache immediately via `onMutate` and roll back only on `onError`.
- **Whenever any UI convention, shared component, or feature changes, update `AGENTS.md` (and `ROADMAP.md` if applicable) in the same commit so future sessions stay in sync.**

### TMDB Local Override and Secrets

- Keep optional `TMDB_API_BASE_URL` support in `supabase/functions/_shared/tmdb.ts` for local development behind ISP blocks.
- The variable is trimmed and trailing slashes are removed. When unset or blank, requests default directly to `https://api.themoviedb.org/3` in production.
- Its example in `supabase/.env.example` stays commented out by default.
- Never commit real tokens, service-role keys, `.env`, `.env.local`, or other secret environment files. Only browser-safe `VITE_` settings may reach frontend code.

### Edge Function CORS and Auth

- **Edge Function CORS headers** - All Edge Function responses (including errors and OPTIONS preflight) must include CORS headers via `corsHeaders()` in `supabase/functions/_shared/http.ts`. The `allowedOrigin()` helper reads `APP_ORIGIN` from env vars. When `APP_ORIGIN` is not set, all origins are allowed (`*`). When set, only listed origins are allowed.
- **Edge Function JWT verification** - Edge Functions that perform their own authentication (e.g. `media-search`, `media-detail`) must set `verify_jwt = false` in `supabase/config.toml`. The Edge Function code handles JWT validation via `requireUser()` rather than relying on Supabase Edge Runtime JWT verification.
- **Edge Function error handling** - All Edge Function handlers must wrap their logic in try/catch and return errors via `errorResponse()` which includes CORS headers, ensuring CORS headers are present even on error responses.
- **media-globe uncapped totalCount** - `GET /media-globe?category=...&limit=300` returns `{ dots, totalCount, category }`: `dots` stays capped at `limit` (default 300, max 800) for WebGL performance, while `totalCount` reports the true uncapped count of titles matching the category — an exact PostgREST head count of `media_items` rows whose `origin_countries` overlap the renderable globe countries (plus the `kind` filter) plus the AniList/TMDB supplement dots actually added, so `totalCount >= dots.length` always holds. The web validates the response with `parseMediaGlobeResponse` from `@cine-verse/contracts` and feeds `totalCount` to `GlobeLiveBadge`; `scripts/smoke-live.mjs` asserts the live shape.

### Browser QA Gate

- **Public discovery routes must never redirect to `/auth`.** `/` (Globe homepage), `/media/:mediaId`, `/title/:mediaId`, and future discovery routes (`/browse`, `/trending`, `/analytics`, `/schedule`) must stay public. Only personal routes (`/watchlist`, `/onboarding`, `/settings`) are gated behind `/auth`.
- **Browser QA is text-based, never screenshot-based.** Verify through Playwright MCP by reading DOM state, network logs, and console output — not images. **Do NOT read `.png`/`.jpg` screenshot files into context during Browser QA.**
- **Homepage (`/`) QA checklist — every item must pass:**
  1. The URL stays on `/` — landing on `/auth` when testing `/` is a FAIL.
  2. Zero console errors and zero failed network requests.
  3. The `media-globe` Edge Function request returns HTTP 200 with a numeric `totalCount` (≥ `dots.length`).
  4. The WebGL `<canvas>` is rendered with visible, non-zero dimensions (`getBoundingClientRect().width > 0` and `height > 0`).
  5. All 5 dock items (filter trigger, `All`, `Movies`, `Series`, `Anime`) are visible, on a single row, and not clipped — each item's `getBoundingClientRect()` lies fully within the viewport.
  6. Clicking a globe dot opens the `MorphingPopoverContent` poster card (`[role="dialog"]`) with a working `/media/:id` link; Escape or an outside click dismisses it and resumes globe rotation.
  7. Pinned country polaroids (`.globe-polaroid` elements with `.globe-polaroid-img` sources) render in the DOM with valid poster `<img>` sources; clicking a polaroid opens the same popover and pauses rotation.
  8. The `GlobeLiveBadge` renders with the `LIVE` label and a non-zero title count through the rolling `<NumberFlow>` digits (the count updates cleanly when switching `All` → `Movies` → `Series` → `Anime`), and its `getBoundingClientRect()` does not overlap the top-left/top-right corner button groups at narrow (375px) and desktop widths.
  9. The Country Inspector Drawer flow works: clicking a DOM polaroid card opens the `PosterPopover`, its `"More from {country}"` button closes the popover and opens the drawer (`[data-slot="drawer-popup"]` visible) with the country name, category filter pills, and `/media/:id` title links; Escape or the close button dismisses it and globe rotation resumes.
- **Anonymous sign-in on public routes:** When a Supabase session is needed for Edge Function calls on a public route, the app calls `supabase.auth.signInAnonymously()` in the background (anonymous sign-ins are enabled on Mumbai). The user is never redirected to `/auth` just to browse the globe.
- **Public discovery routes render inside `WatchlistEntryProvider`** (mounted by `EnsureAnonSession` in `App.tsx`) so `TitleSidebar` and `TitleDetailTabs`' `WatchlistPosterAction` can open the watchlist entry editor on public title pages — anonymous sessions carry a real `auth.uid()`, so caller-scoped watchlist RPCs accept them, and `+` buttons stay disabled while membership is `"unknown"`. Keep the provider on any new public route group that renders watchlist actions; personal routes keep their own provider inside `RequireAuth` and the groups are disjoint, so providers never nest.

## Verification and Git Workflow

Run these verification commands from the repository root:

```sh
npx pnpm exec deno fmt supabase/functions
npx pnpm typecheck
npx pnpm lint
npx pnpm test
```

- `typecheck` builds contracts, typechecks workspace packages, and runs strict Deno checks for all Edge Function entry points.
- `lint` runs workspace linters, Deno lint, and Deno formatting checks.
- `test` runs contract tests, web mapper tests, Deno normalization/TMDB/watch-provider/FCM tests, and the PGlite DB/RLS suite. It does not require a hosted Supabase project.
- Useful focused commands are `npx pnpm test:edge`, `npx pnpm test:db`, and `npx pnpm --filter @cine-verse/contracts build`.
- Use `npx pnpm build` for the workspace production build.
- Keep commits small, focused, and conventional. Stage intended files explicitly and inspect `git status` before committing.
- Do not stage unrelated local configuration changes or untracked secret files.
- Never write UTF-8 BOM characters when creating `.env` or configuration files on Windows.

## Roadmap Tracking

- After every completed milestone, update `ROADMAP.md` checkboxes (`[x]` / `[ ]`) and commit hashes to reflect the latest `git log` state, then commit `ROADMAP.md` together with the milestone changes.
