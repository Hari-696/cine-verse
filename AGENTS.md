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
- **Globe homepage HUD and starfield.** The single top chrome comes from `FloatingGlassmorphicNavbar` in `AppShell` (sidebar trigger, `AbhinayamLogo` brand slot with `aria-label="Abhinayam home"`, nav, search, theme switch, profile) — `HomePage` must not render a second page-level HUD. `HomePage` mounts a full-viewport `#starfield` canvas (DPR-scaled, resize-aware, animation cancelled on unmount) plus `AuroraBackdrop` in a fixed `z-0` background layer outside the loading gate; `CineGlobe` keeps `placeholderData: keepPreviousData` so switching `All`/`Movies`/`Series`/`Anime` keeps the previous dots mounted instead of flashing the full-screen loader. `GlobeLiveBadge` (`apps/web/src/components/ui/globe-live-badge.tsx`) is mounted on `HomePage` pinned below `FloatingGlassmorphicNavbar` (fixed `top-24 right-6 sm:top-28 sm:right-8`, `z-35`) and wired to real `media-globe` `totalCount` data. The AppShell `AttributionFooter` sits at `relative z-10` so its links stay clickable above the fixed globe, with extra bottom clearance (`pb-28`) on `/` above the bottom category dock. `GlobeLiveBadge` respects `prefers-reduced-motion` via the `live-pulse` keyframes neutralized in `index.css`. The filter trigger lives at the left end of the bottom category dock, separated from `All`/`Movies`/`Series`/`Anime` by a hairline divider; all five dock items must stay on one unclipped row from 375px up. The navbar settings link overflows into the Search input at 1024×768 and is fixed by wrapping the nav links in `min-w-0 overflow-hidden`.
- **Brand identity is `AbhinayamLogo`** (`apps/web/src/components/AbhinayamLogo.tsx`), the site-wide brand slot — never reintroduce `CineVerseLogo`/`Cine·Verse` wordmarks in UI (the legacy `CineVerseLogo.tsx` file has been removed). The component takes `variant?: "full" | "icon"`: `"icon"` is the standalone square emblem (favicon/navbar); `"full"` is the emblem + `"Abhinayam"` wordmark lockup. Design invariants: the emblem is the Concept 2 **dual-arc horizon** — a wide shallow arc beneath a narrower offset arc plus a single point of light (stroke 2.8 in a 64-unit box, round caps) — with no eyes, film reels, clapperboards, or play-triangle clichés; the wordmark sets **"Abhinayam" in Comfortaa 600** (a softly rounded geometric sans with open circular bowls, closest to Telugu script geometry), loaded as a webfont in `index.html` (`Comfortaa:wght@600`, `display=swap`). The `full` lockup is one SVG (viewBox `0 0 764 130`): the emblem scaled 1.9× on the left and a `<text>` wordmark (Comfortaa, font-size 100, 0.02em tracking, baseline y=92) on the right — the wordmark relies on the loaded webfont, so keep the `index.html` font link. Theming: light mode deep charcoal-slate ink `#1A1D24` (for `#FAF8F5` alabaster surfaces); dark mode off-white ink `#F1F5F9` with a subtle electric-cyan `#22D3EE` accent on the emblem's point of light (for `#090B10` obsidian surfaces); both variants stay crisp at 16px–32px with no `feTurbulence`/`feDisplacementMap` grain. Standalone assets: `apps/web/public/abhinayam-icon.svg` (the favicon `<link rel="icon">` in `index.html`, whose `<title>` is `Abhinayam — Your watchlist, mapped`) is the emblem alone and themes via `prefers-color-scheme`; `apps/web/public/abhinayam-logo.svg` is the full lockup with Comfortaa 600 (latin subset) embedded as a base64 woff2 so it renders identically standalone, also `prefers-color-scheme`-themed. Brand-slot wiring: `FloatingGlassmorphicNavbar` renders the single `aria-label="Abhinayam home"` brand link on AppShell routes (icon emblem plus wordmark from `sm` up); `HomePage` renders no duplicate HUD brand link; `AuthPage` and `OnboardingPage` render the full lockup.
- **NumberTicker components use `@number-flow/react`** (`apps/web/src/components/ui/number-ticker-05.tsx` is the verbatim 21st.dev NumberTicker 05 stats counter: emerald ping dot, `NumberFlow` with `notation: "standard"`/`compactDisplay: "short"` format and `decimals` fraction digits, optional label). Mounted on `/analytics` (`AnalyticsPage.tsx`) replacing the static numeric stat readouts inside `TiltGlowCard` KPI cards (Total Watchlist Titles, Average User Rating with 1 decimal, Viewing Velocity, Engagement Score) wired to real watchlist metrics. Any future animated stats counter should build on `NumberFlow` with `tabular-nums` rather than hand-rolled digit spans.
- **Drawers use the self-contained Base UI adapter** (`apps/web/src/components/ui/drawer.tsx`): a local `cn` (drops Base UI callback classNames), an inline `cva` `Button`, position-aware swipe-direction mapping (`bottom`→down, `top`→up, `left`→left, `right`→right), `default`/`straight`/`inset` variants, `showBar` drag handle, `showCloseButton`, snap-point pass-through (`snapPoints`, `snapToSequentialPoints`), and the drawer menu parts (checkbox/switch/radio items) built on `@base-ui/react/checkbox`, `/radio`, `/radio-group`. Never mix it with other drawer implementations; modal overlays stay at `z-50`.
- **The Country Inspector Drawer** (`apps/web/src/components/globe/CountryInspectorDrawer.tsx`) is a bottom drawer (`position="bottom"`, `showBar`, `showCloseButton`, `snapPoints={["340px", 1]}` with `snapToSequentialPoints`) opened from two triggers: clicking any country polygon on `CineGlobe` (which also dismisses any open `PosterPopover` and zooms the globe behind the drawer) and the compact `"More from {country}"` button at the bottom of `PosterPopover`. It pauses globe auto-rotation while open and resumes on any user-driven close (Escape, close button, outside press, swipe-down — all funnel through `onOpenChange(false)`). Inside: `DrawerHeader` with the country name + visible title count, compact `All`/`Movies`/`Series`/`Anime` filter pills over the country's loaded dots, and a scrollable `DrawerPanel` poster grid whose cards link straight to `/media/:id` (poster, title, year, rating, category badge). Key it by country code so the pill filter resets per country.
- **The `CineGlobe` country hover tooltip reuses the `<AnimatedTooltip>` animation language** (`apps/web/src/components/ui/animated-tooltip.tsx`, verbatim 21st.dev component adapted to `motion/react` + native `<img>`): a cursor-following `pointer-events-none` floating tooltip with the `stiffness: 260, damping: 10` spring entrance, subtle cursor-driven tilt springs (`stiffness: 100, damping: 5`), and dual bottom gradient accent lines (`via-emerald-500` + `via-sky-500`), showing the hovered country name (bold) and its live title count from the active dots. Pointer coordinates live in motion values (no globe re-renders) and the position is clamped inside the viewport; it hides immediately when no polygon is hovered, when the pointer leaves the globe container, while `PosterPopover` is open, or while the Country Inspector Drawer is open.
- **Globe HUD & filter conventions (Batch 2).** The top-right HUD slot renders `<ProfileDropdown>` (`apps/web/src/components/hud/ProfileDropdown.tsx`, Radix avatar menu, `z-[1000]` content): anonymous sessions show a "Guest Explorer / Browsing anonymously" header with a "Sign In / Create Account" (`/auth`) footer; signed-in users show displayName/email with "Sign Out". Grouped actions: My Watchlist (`/watchlist`), Browse (`/browse`), theme toggle (`useTheme`), Settings (`/settings`). The bottom-dock `[⧨ Filter]` button opens `<GlobeFilterDrawer>` (`apps/web/src/components/globe/GlobeFilterDrawer.tsx`, Base UI drawer, `position="left"` ≥640px / `"bottom"` below via `useSyncExternalStore` on the breakpoint media query): release-year histogram + Min/Max Year inputs (adapted from the coss price-slider pattern, no currency labels), rating dual-range slider (0–10, step 0.5, live `<output>`), country quick-facet chips derived from the loaded dots, "Reset filters", and a "Show {N} titles" apply button. Globe filter state is URL-synced through nuqs (`yearMin`, `yearMax`, `ratingMin`, `ratingMax`, `country`) via the shared `useGlobeFilterParams()` hook. HomePage passes these filter params upstream to `media-globe` (~300ms debounced) while `filterDotsByGlobeFilters()` applies an immediate optimistic in-memory pass; `media-globe/index.ts` applies `yearMin`/`yearMax`/`ratingMin`/`ratingMax`/`country` directly to TMDB discover calls and prioritizes live trending (TMDB trending/popularity + AniList trending for anime) when no explicit sort is set, falling back to `media_items`. Full-range slider selections collapse to `null` URL params so the dock badge / `activeFilterCount` stays clean. `NuqsAdapter` (`nuqs/adapters/react-router/v7` — this is a Vite + React Router app, never `nuqs/adapters/next/*`) wraps `<Routes>` inside `BrowserRouter` in `App.tsx`. `CineGlobe` takes `externalOverlayOpen` (pauses auto-rotation while the filter drawer is open; on close, rotation resumes only when no other pause source — dot popover, inspector drawer — holds it) and `inspectorLoading` (renders `CountryDrawerSkeleton` inside `CountryInspectorDrawer`'s optional `loading` prop while globe data refetches).
- **Skeleton loading states.** `apps/web/src/components/ui/media-skeletons.tsx` exports `PosterCardSkeleton`, `CountryDrawerSkeleton`, and `TitleDetailSkeleton` (mirrors the real `/media/:id` hero + poster-overlap + tabs layout, `role="status"` + `aria-busy`). `TitlePage`'s `isLoading` branch renders `<TitleDetailSkeleton />`; new media-loading states should reuse these instead of hand-rolled pulse divs.
- **`/browse` page.** `/browse` is a public discovery route rendered by `apps/web/src/pages/BrowsePage.tsx` inside the `EnsureAnonSession` group (never gated behind `/auth`). It calls the `browse-feed` Edge Function and renders: a top filter row (`aria-label="Browse filters"`) of type (`all`/`movie`/`tv`/`anime`), genre, sort (`trending`/`top_rated`/`newest`), and platform controls, all URL-synced through `?type=`, `?genre=`, `?sort=`, `?platform=` with a clear/reset button; a "Trending Now" grid of non-anime movies/series; and a `section[aria-label="Top Anime"]` grid of anime titles. Cards link to `/media/tmdb:movie:<id>`, `/media/tmdb:tv:<id>`, or `/media/anilist:<id>`. The single top header/brand comes from `AppShell`'s `FloatingGlassmorphicNavbar` (BrowsePage renders no page-level header). `browse-feed/index.ts` accepts `type`, `genre`, `sort`, and `platform`; it prefers AniList trending for anime (`type=anime` or the anime shelf) with TMDB fallback, and applies TMDB trending/top_rated/newest sorting for movies and series. The Batch 3 `SpotlightHero`, `PlatformMarquee`, and `TrendingCarousel` components remain under `apps/web/src/components/browse/` for future use but are not mounted on `/browse` today.
### Batch 3 components (currently unmounted)
  - `SpotlightHero` (`apps/web/src/components/browse/SpotlightHero.tsx`, adapts aceternity `card-spotlight`): `#1 GLOBAL / FEATURED PICK` hero with an inline `motion/react` cursor-following radial mask (`useMotionValue` + `useMotionTemplate`; cyan glow in dark, slate lens tint in light) plus the registry `CanvasRevealEffect` dot shimmer (`showGradient={false}`; additive blending makes the same cyan/violet dots read on both themes). Background chain: `backdropUrl` + token scrims → heavily blurred poster ambient layer → theme-aware gradient wash, with per-URL `onError` degradation. Crisp 2:3 poster column on `md+`, `bg-primary` "View details" CTA linking to `/media/:id`, `useReducedMotion` gating. Props: `SpotlightHeroItem { id, title, posterUrl, backdropUrl?, synopsis?, rating, year, kind, country }`.
  - `PlatformMarquee` (`apps/web/src/components/browse/PlatformMarquee.tsx`, adapts magicui `marquee`): pause-on-hover single-row strip of 10 streaming platforms (Netflix, Prime Video, Apple TV+, Disney+ Hotstar, JioCinema, Crunchyroll, MUBI, SonyLIV, Zee5, Aha — exported `PLATFORMS` constant with per-brand tint hexes shown as pill dots), `repeat={3}`, `--duration:48s`, mask-image edge fades. Pills become focus-guarded `<button data-provider aria-pressed>` elements only when `onSelectProvider` is passed (toggle-off semantics; a focus-capture handler redirects keyboard focus out of the Marquee's `aria-hidden` duplicate copies); otherwise they render as non-interactive `<span>`s — never dead buttons.
  - `TrendingCarousel` (`apps/web/src/components/browse/TrendingCarousel.tsx`, adapts aceternity `apple-cards-carousel`): horizontal snap-scroll momentum poster rail (`snap-x snap-mandatory`, hidden scrollbars, edge fades, end-disabled arrow buttons) of portrait 2:3 cards linking to `/media/:id` with year/rating/kind overlay and a theme-aware initials placeholder for null posters. Exports `TrendingCarouselItem`, `TrendingPosterCard`, and `TrendingCarousel`; the optional `renderCard?: (item) => ReactNode` prop is the documented seam for dropping in a future 21st.dev 3D Tilt Card without rewriting the rail. Purely presentational — no fetching, empty `items` renders `null`.
  - Batch 3 vendored registry files: `apple-cards-carousel.tsx`, `card-spotlight.tsx`, `canvas-reveal-effect.tsx`, `marquee.tsx` under `components/ui/` plus the `use-outside-click.tsx` hook — all carry the strict-mode fixes described in "Registry component installs" and must keep passing typecheck/lint when touched.
- **`/media/:id` Detail Experience (Batch 4).** `TitlePage` composes every Batch 4 component from `apps/web/src/components/media/`: `<PageScrollProgress />` first in the page, `MediaDetailsTabs` in the right column (the legacy `TitleDetailTabs` and `CineVerseLogo` files have been removed), and the engagement band handed to `MediaDetailsTabs`' optional `headerSlot` prop (rendered between the header/warnings block and the tab bar): `MediaActionsBar` + `MediaStarRating` + `CastAvatarGroup`. The legacy `WatchNowModal` has been removed; `TitlePage` and `WatchlistPosterCard` both use `WatchNowDialog` (modal overlays stay at `z-50`). `TitlePage`'s "Copy share link" copies the canonical `${window.location.origin}/media/${item.id}` URL and announces the result through an `aria-live` status line. Unknown routes render `NotFoundPage` (links to `/` and `/browse`) instead of redirecting; `AppShell` treats unknown paths as public so the 404 page never loops into onboarding or `/auth`.
  - `WatchNowDialog` (`media/WatchNowDialog.tsx`, adapts coss `comp-317`): a controlled Radix dialog (`open`/`onOpenChange`) that renders the already-fetched `MediaDetailDTO` — it never fetches internally — with the comp-317 sticky-header scrollable body. Provider tiles are grouped into **Stream** (`flatrate`/`free`/`ads`), **Rent**, and **Buy** (empty groups are skipped) with `watchUrl ?? TMDB-search` fallback hrefs opening in a new tab; AniList `externalStreamingLinks` get their own subsection (Google-favicon → `link.icon` with color tint → initials fallback chain); a dashed-border empty state covers titles with no offers; catalog links (TMDB/AniList) and the JustWatch/TMDB attribution footer (a license requirement — keep it on any availability UI) close the dialog.
  - `MediaDetailsTabs` (`media/MediaDetailsTabs.tsx`): faithful port of the old `TitleDetailTabs` header block (kind label, airing-status pill, favorite badge, h1, original title, meta row, genre chips, next-airing banner, warnings — now light+dark readable) plus a sliding-pill segmented tab bar built on the motion-primitives `AnimatedBackground` (`Overview`, `Seasons & Episodes`, `Cast & Crew`, `Reviews`) with full tab a11y (roving tabindex, Arrow/Home/End). The old "Similar" tab content is folded into Overview (recommendations + connected titles) so nothing is lost. `Seasons & Episodes` hosts `SeasonsAccordion` (adapts coss `comp-341`'s plus/minus morph trigger; `collapsible` single accordion; season poster + metadata + watched count from `seasonProgress`, with a marked drop-in slot for a future episode list). `Reviews` is a placeholder empty state with a drop-in slot comment for future 21st.dev review cards — never fake data.
  - `MediaEngagement` (`media/MediaEngagement.tsx`): `MediaStarRating` (adapts coss `comp-171`) maps 1–5 stars onto the persisted watchlist `userScore` as `stars × 2` (2/4/6/8/10 — always contract-valid 0–10 with one decimal, so no contracts change is needed) through `useWatchlistEntryMutation` (optimistic cache patch + rollback on error; `upsert_watchlist_entry` creates the entry at default rank when the title is not on the watchlist yet). Guests (`loading || session === null || session.user.is_anonymous === true`) rate locally only and see a "Sign in to save your rating" link to `/auth`; clicking the selected star again clears the score (`userScore: null`); W3C radiogroup keyboard pattern with roving tabindex. `CastAvatarGroup` (adapts coss `comp-409`): overlapping 40px avatars (`ring-2 ring-background`, photo or initials fallback) plus a `+N` overflow button whose `title`/`aria-label` list the remaining names; renders `null` for an empty list (the caller owns any "not listed" state).
  - `MediaActionsBar` (`media/MediaActionsBar.tsx`): magicui `ShimmerButton` primary "Watch Now" CTA (brand electric-cyan `#22D3EE` shimmer, `borderRadius 0.75rem` to match `rounded-lg` controls) plus a secondary "Watch Trailer" button that renders only when `trailerYoutubeId` is a non-empty string and opens a `z-50` Radix dialog with a 16:9 `youtube-nocookie` embed. `PageScrollProgress` is a thin wrapper around magicui `ScrollProgress` (cyan→sky→emerald gradient replacing the default purple/pink/orange, `pointer-events-none` is mandatory so the 2px bar can never intercept HUD clicks, stays at `z-50`) — mount it once per scrolling public page: `TitlePage` and `/browse` (`BrowsePage.tsx`).
- **Registry component installs.** `apps/web/components.json` configures the shadcn CLI for this Tailwind v4 app (`"css": "src/index.css"`, `@/*` aliases, `rsc: false`, registries `@diceui`, `@aceternity` → `https://ui.aceternity.com/registry/{name}.json`, `@magicui` → `https://magicui.design/r/{name}`). Vendored registry files (Dice UI data-table suite, coss `comp-*` demos, aceternity `apple-cards-carousel`/`card-spotlight`/`canvas-reveal-effect`, magicui `marquee`, Radix wrappers under `components/ui/`) live in `src` and are typechecked/linted like app code; they carry strict-mode fixes (`exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax` type-only imports, `@/lib/utils` `cn` imports, `motion/react` instead of `framer-motion`, native `<img>` instead of `next/image`) that must keep passing when touched. The marquee keyframes live in the `@theme inline` block of `index.css` (`--animate-marquee` / `--animate-marquee-vertical`); Batch 4 added `--animate-shimmer-slide` / `--animate-spin-around` (magicui shimmer-button sparks) and `--animate-accordion-down` / `--animate-accordion-up` (Radix accordion height animation) there too, alongside `ui/shimmer-button.tsx`, `ui/scroll-progress.tsx`, motion-primitives `ui/animated-background.tsx` (strict-mode fixes: type-only imports, lazy-init `defaultValue` state instead of a syncing effect, conditional `transition` spread), and Radix-based `ui/accordion.tsx` / `ui/radio-group.tsx` (built on the `radix-ui` package). Data-table date formatting lives in `@/lib/data-table-format` (its own `formatDate(date, intlOptions)` signature) — never merge it into `@/lib/format`, whose `formatDate(value, includeYear)` signature the watchlist/title UI depends on.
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

- **Public discovery routes must never redirect to `/auth`.** `/` (Globe homepage), `/browse` (platform filter + Trending Now / Top Anime grids), `/media/:mediaId`, `/title/:mediaId`, and future discovery routes (`/trending`, `/analytics`, `/schedule`) must stay public. Only personal routes (`/watchlist`, `/onboarding`, `/settings`) are gated behind `/auth`.
- **Browser QA is text-based, never screenshot-based.** Verify through Playwright MCP by reading DOM state, network logs, and console output — not images. **Do NOT read `.png`/`.jpg` screenshot files into context during Browser QA.**
- **Homepage (`/`) QA checklist — every item must pass:**
  1. The URL stays on `/` — landing on `/auth` when testing `/` is a FAIL.
  2. Zero console errors and zero failed network requests.
  3. The `media-globe` Edge Function request returns HTTP 200 with a numeric `totalCount` (≥ `dots.length`).
  4. The WebGL `<canvas>` is rendered with visible, non-zero dimensions (`getBoundingClientRect().width > 0` and `height > 0`).
  5. All 5 dock items (filter trigger, `All`, `Movies`, `Series`, `Anime`) are visible, on a single row, and not clipped — each item's `getBoundingClientRect()` lies fully within the viewport.
  6. Clicking a globe dot opens the `MorphingPopoverContent` poster card (`[role="dialog"]`) with a working `/media/:id` link; Escape or an outside click dismisses it and resumes globe rotation.
  7. Pinned country polaroids (`.globe-polaroid` elements with `.globe-polaroid-img` sources) render in the DOM with valid poster `<img>` sources; clicking a polaroid opens the same popover and pauses rotation.
  8. The homepage renders no duplicate page-level HUD/brand header — only the single `FloatingGlassmorphicNavbar` `aria-label="Abhinayam home"` link exists; the AppShell `AttributionFooter` links sit above the fixed globe (`z-10`) and remain clickable, with extra bottom clearance (`pb-28`) on `/` above the category dock. The `#starfield` canvas is initialized with non-zero dimensions.
  9. The Country Inspector Drawer flow works: clicking a DOM polaroid card opens the `PosterPopover`, its `"More from {country}"` button closes the popover and opens the drawer (`[data-slot="drawer-popup"]` visible) with the country name, category filter pills, and `/media/:id` title links; Escape or the close button dismisses it and globe rotation resumes.
- **`/media/:id` QA checklist — every item must pass:**
  1. The URL stays on `/media/:mediaId` (or `/title/:mediaId`) — landing on `/auth` is a FAIL — and the detail query renders content (no error panel) with zero console errors and zero failed network requests.
  2. `PageScrollProgress` is mounted: a `fixed top-0` bar with `pointer-events: none` and `z-50` (same for `/browse`).
  3. The engagement band renders between the header and the tab bar: the shimmer "Watch Now" CTA (`aria-label` starts with "Watch now:"), "Watch Trailer" only when the title has a trailer, the star `radiogroup`, and the cast avatar row when cast data exists.
  4. `WatchNowDialog` opens from the CTA (or the sidebar's "▶ Watch Now") showing the title, "Availability for {country}", grouped Stream/Rent/Buy tiles or the empty state, and the TMDB attribution footer; Escape closes it.
  5. All four segmented tabs (`#media-tab-overview|seasons|cast|reviews`) switch with `aria-selected` moving to the clicked tab, the AnimatedBackground sliding pill present, and correct panel content (seasons accordion or movie empty state; Reviews placeholder).
  6. Clicking a star sets `aria-checked` on it, shows "Your rating: N/5", and — for anonymous/guest sessions — the "Sign in to save your rating" link to `/auth` (no mutation fires for guests).
- **Anonymous sign-in on public routes:** When a Supabase session is needed for Edge Function calls on a public route, the app calls `supabase.auth.signInAnonymously()` in the background (anonymous sign-ins are enabled on Mumbai). The user is never redirected to `/auth` just to browse the globe.
- **Public discovery routes render inside `WatchlistEntryProvider`** (mounted by `EnsureAnonSession` in `App.tsx`) so `TitleSidebar` and `MediaDetailsTabs`' `WatchlistPosterAction` can open the watchlist entry editor on public title pages — anonymous sessions carry a real `auth.uid()`, so caller-scoped watchlist RPCs accept them, and `+` buttons stay disabled while membership is `"unknown"`. Keep the provider on any new public route group that renders watchlist actions; personal routes keep their own provider inside `RequireAuth` and the groups are disjoint, so providers never nest.

- **For any UI/visual verification, delegate to the `visual-qa` subagent (Gemini vision) instead of calling `browser_take_screenshot` directly from the primary coding agent.**
- **Mobile title detail + focused onboarding shell (2B-2).** On `<lg` viewports, `TitlePage` orders content as poster (overlapping the banner with tighter `-mt-12 sm:-mt-14`), then title/metadata → engagement/CTA band → tabs → info sidebar (`MediaDetailsTabs` accepts `infoSlot`; `TitleSidebarPoster`/`TitleSidebarInfo` split the sidebar on mobile). The tab bar is a 2-column grid below `sm` and inline flex above it so all four labels fit at 360–375px. `MediaActionsBar` owns the single primary "Watch Now" CTA (`background="var(--primary)"` + `text-primary-foreground` for dark/light contrast) with "Watch Trailer" secondary; `TitleSidebar` no longer renders a competing Watch Now button. The banner collapses when no backdrop exists, and "← Back to watchlist" is a theme-aware pill. `WatchNowDialog`'s close button is `aria-label="Close"` with a `40×40` hit area. Home dock controls and navbar icon controls use 40–44px touch targets. `/onboarding` renders a minimal AppShell header (brand + Theme switch only, no nav/search/footer), nested `min-h-screen` wrappers are removed from onboarding and `AppEmptyState`, and all onboarding/settings labels are associated via `htmlFor`/`id` (`CountrySelect` accepts `id`). Settings inputs use `AppInput`/`CountrySelect`; the country picker on `/onboarding` and `/settings` is `<CountrySelect showName ... />` backed by flagcdn.com `codes.json` (fetching `en/codes.json`, cached), preserving the exact 2-letter uppercase ISO code saved to the profile. `WatchlistPage` loading uses `PosterCardSkeleton` and its empty-state retry calls `watchlist.refetch()`.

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

## Full Automation & Skill Usage

- **Manual-only daily testing (no cron/schedule).** All automation is manual-only — there are no `schedule:`/`cron:` triggers in GitHub Actions (CI runs only on `workflow_dispatch`) and no timer/interval scheduling in local automation scripts. Expose a single clean manual entry point:
  - `/daily-test` slash command (`.opencode/commands/daily-test.md`) — run the full daily test suite on demand when you start your day.
  - `pnpm test:daily` — runs the cross-browser E2E verification (`apps/web/scripts/e2e-verify.mjs`) against `E2E_URL` (default `http://localhost:5173`, override for production).

- **Skills wired into every daily test run.** Before any QA pass, load all relevant testing/QA/taste skills so each run evaluates both functional correctness and visual/UI taste across light/dark themes and desktop/mobile viewports:
  - `playwright-automation` — production-grade Playwright E2E (user-facing locators, auto-waiting, no `waitForTimeout`)
  - `accessibility` / `accessibility-testing` — WCAG 2.1 AA, keyboard nav, ARIA, focus management
  - `ui-styling` — Tailwind/shadcn design tokens, light/dark contrast, responsive layout
  - `visual-testing` — screenshot baselines, visual regression
  - `ui-research` — UI pattern reference
  - `emil-design-eng` — UI polish & motion decisions
  - `agentic-browser-testing` — goal-driven browser exploration
  - `qa-start` / `qa-project-context` — QA context & strategy
  - `ui-design` — accessible UI components & states
  - `web-typography` — readable font sizes & contrast
  - `color-theory` — WCAG contrast requirements

- **Daily test coverage (full baseline).** A green run covers:
  - `/` (Globe, polaroids, starfield, server-backed filters & trending)
  - `/browse` (Trending, AniList anime, type/genre/sort/platform filters & reset)
  - Global CMDK (`Ctrl+K`, live `media-search`, keyboard nav, theme toggle)
  - `/media/:id` (metadata, streaming links, trailer/layout, MotionBreadcrumb, back-navigation)
  - `/analytics` (TiltGlowCards)
  - `/watchlist` & `/settings` (`AppCombobox`, auth-gated route behavior / authenticated test if test credentials or local seed session are available)
  - Code-split route transitions (0 console/chunk errors) + `pnpm build`, `pnpm typecheck`, `pnpm lint`, `pnpm test`

- **Exit criteria.** A green run = 0 build/typecheck/lint/test errors AND all E2E checks PASS. Any PARTIAL/FAIL result flags remaining gaps (e.g., auth-gated routes if no test session exists) for follow-up.

- **Automated commit, deploy, and push.** After passing `pnpm build`, `pnpm typecheck`, `pnpm lint`, and `pnpm test` (0 errors), automatically:
  1. Commit all intended changes with a clear conventional commit message (e.g. `feat(web): ...`, `fix(web): ...`, `perf(web): ...`).
  2. Deploy any modified Supabase Edge Functions under `supabase/functions/` using `supabase functions deploy <fn>` (with `--yes` to skip the agent-mode confirmation prompt).
  3. Push to `origin main`.
  
  Do not ask the user to run these shell commands manually once verification passes.

- **Skill usage before multi-file changes.** Before starting any multi-file change, UI refactor, backend/Edge Function update, or QA pass, check the available skills first and load any relevant skill if it improves quality (e.g. `accessibility` for UI changes, `playwright-automation` for QA passes, `edge`/Denis-related skills for Edge Function work, `ui-styling` for component refactors). Skip loading skills for trivial one-line edits.

## Roadmap Tracking

- After every completed milestone, update `ROADMAP.md` checkboxes (`[x]` / `[ ]`) and commit hashes to reflect the latest `git log` state, then commit `ROADMAP.md` together with the milestone changes.


## Navigation Components (Batch 5)

### `LiquidGlassExpandableSidebar` (`apps/web/src/components/ui/liquid-glass-expandable-sidebar.tsx`)
- 21st.dev `LiquidGlassExpandableSidebar` ported into `apps/web/src/components/ui/`.
- Desktop left-rail navigation mounted in `AppShell` (`hidden md:block`, fixed left, `z-30` below modals), `defaultExpanded={false}` (68px icon rail) so it never crowds the 3D Globe.
- `onNavigate` wired to React Router `navigate(item.href)` with `event.preventDefault()`; `activeId` bound to `useLocation().pathname`.
- Groups: Discover (Globe `/`, Browse `/browse` with Movies/Series/Anime children) and Library (Watchlist `/watchlist`, Analytics `/analytics`).
- Account footer shows current Supabase user's initials/name, or "Sign In → `/auth`" when anonymous/logged out.
- Hidden on `/auth` and `/onboarding`.
- Semantic colors inherit from Abhinayam's Dark/Light tokens (`html.dark` / `html.light`) via CSS variables (`--gn-card`, `--gn-ink`, etc.).
- Removed unused `notchedPath`/`notchDepth` refraction helpers so `typecheck` and `lint` have 0 errors.
- Exports `LiquidGlassExpandableSidebar` (default) plus `ExpandableGlassSidebarProps`, `GlassNavItem`, `NavigationGlassProps`, `GlassSettings`, `GlassNavGroup`, `GlassSidebarItem`.

### `MacFloatingDock` (removed)
- The unused legacy `apps/web/src/components/ui/mac-style-floating-dock.tsx` file was deleted in the Batch 2A UX cleanup; it was never mounted in `AppShell` (navigation lives in `FloatingGlassmorphicNavbar` plus the sidebar drawer).

### `e2e-verify.mjs` cross-browser upgrade (`apps/web/scripts/e2e-verify.mjs`)
- Controlled via `E2E_BROWSER=chromium|firefox|brave|edge|all` (default `all`).
- Chromium (bundled, always required), Firefox (`firefox`), Brave (`chromium.launch({ executablePath })` at the standard Windows install paths), Edge (`chromium.launch({ channel: "msedge" })`).
- Logs `[SKIP]` cleanly if an optional browser binary isn't installed; exits with code 1 if ANY detected browser fails ANY assertion.
- Assertions cover the globe homepage (starfield/Aurora DOM, WebGL canvas, polaroid overlap, sidebar trigger/overlay + Escape, globe filter drawer with >50 countries), `/onboarding` body length, `/browse` (browse-feed 200, single `aria-label="Abhinayam home"` header, platforms above Trending Now with loaded logos, Top Anime distinct from Trending Now, platform filter `?platform=`, theme switch toggle/restore), navbar items/routes, motion breadcrumb on `/media/:id`, and `/auth` sidebar hidden.
- External Supabase network-connectivity checks are reported as non-fatal `[WARN]` (they depend on remote Edge Function availability); DOM/navigation assertions are hard failures.

### Day 5 — Global Command Menu (CMDK) (`apps/web/src/components/ui/command-menu.tsx` + `apps/web/src/components/search/GlobalCommandMenu.tsx`)
- Base component `CommandMenu` with `CommandMenuItem`, `Kbd`, `SearchIcon`, `SparklesIcon`, and `useCommandShortcut` exported from `command-menu.tsx`. Portals to `document.body`, renders a `role="dialog"` panel with `aria-modal`, fuzzy subsequence scoring (`fuzzyScore`), matched-char highlighting (`highlightMatch`), keyboard navigation (`↑/↓/Home/End/Enter/Esc`), focus trap + restoration on close, and `prefers-reduced-motion` support (no entrance animation when enabled).
- `CommandMenu` accepts optional `onQueryChange(query)` (fires on every input change so the parent can trigger debounced live search) and `isLoading` (shows a subtle inline loading indicator in the search bar).
- `GlobalCommandMenu` mounts once globally in `AppShell` so `Ctrl+K` (Windows/Linux) / `⌘K` (macOS) toggles it from any route via `useCommandShortcut`. The Floating Navbar's `SearchPalette` focus handler calls `onOpenCommandMenu()` to open it as well. Items: live Media Results (debounced ~250ms via `media-search` Edge Function, title + media-type/year description, navigates to `/media/:id`), Navigation links (Globe `/`, Browse `/browse`, Watchlist `/watchlist`, Analytics `/analytics`, Settings `/settings`), and a Theme toggle action (uses `useTheme().toggleTheme()` so it persists via cookie). No placeholder "Ask AI" row is rendered (`showAskAI` omitted).
- Full Light/Dark contrast uses the app's design tokens: glass/popover surface (`bg-card` / `dark:bg-zinc-950`), crisp border (`border-border` / `dark:border-zinc-800`), readable muted text (`text-muted-foreground` / `dark:text-zinc-400`).

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

When the user types `/graphify`, use the installed graphify skill or instructions before doing anything else.

Rules:
- When graphify-out/graph.json exists, use the graph before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. For a precise structural lookup, run a terse `file:line` command — `graphify def NAME`, `graphify callers NAME` / `graphify callees NAME` (add `--depth 3` for callers of callers), `graphify chain FROM TO`, `graphify importers FILE`, `graphify tests NAME`, or `graphify outline FILE`; `callers` already cross-checks with rg, so do not grep again to confirm. Use `graphify query "<question>"` for a broad question about how a feature spans files. Read raw files only for the lines these commands point to. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. When the answer is under a Markdown heading, `graphify section "<heading>"` prints that section's text, so the .md need not be opened. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- Dirty graphify-out/ files are expected after hooks or incremental updates; dirty graph files are not a reason to skip graphify. Only skip graphify if the task is about stale or incorrect graph output, or the user explicitly says not to use it.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.

# graphify
- **graphify** (`.claude/skills/graphify/SKILL.md`) - any input to knowledge graph. Trigger: `/graphify`
When the user types `/graphify`, use the installed graphify skill or instructions before doing anything else.
