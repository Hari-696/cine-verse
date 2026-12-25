# Cine-Verse Roadmap

## Original Plan

A **$0 local-first media tracker** with:

- **Unified TMDB + AniList** catalog with anime deduplication and TMDB ↔ AniList movie matching
- **5-rank priority system** (R1 Must-Watch Now → R5 Backlog / Maybe) with configurable decay and deadline timers
- **Browser extension auto-tracker** (Chrome/Brave) to record watched media
- **Map Homepage** for geographic discovery
- Future **Supabase Cloud + Vercel/Cloudflare Pages** deployment

---

## Completed Phases

| Phase | Description | Status | Commits |
|-------|-------------|--------|---------|
| Phase 1A | Monorepo init, shared rank contracts, contract/deduplication/RLS verification tests | [x] | `6d6638f`, `755ddd4` |
| Phase 1B | Catalog schema, anime deduplication, Rank 1–5 schema, RLS, RPCs; TMDB + AniList edge proxy with anime series deduplication | [x] | `d9fdac6`, `b3984c4` |
| Phase 2A | Web core: auth, onboarding, search, basic 5-rank watchlist view; profile DTO mapping fixes | [x] | `dc2aac9`, `aecd383`, `fbed164` |
| Phase 2B | Watchlist features: relevance/popularity search ranking, `TMDB_API_BASE_URL` override, pg_cron decay job, drag-and-drop Decay Kanban, TMDB watch providers, Deno WebCrypto FCM dispatcher | [x] | `2e678df`, `7808e1f`, `62b9950`, `3ae2026`, `ebf5130`, `05147db` |
| MiruRo UI Overhaul | Kanban drag fixes, Watch Now deep links/icons, media-detail enrichment (cast, staff, seasons, trailers, recommendations), episode progress tracking, rich watchlist fields, hover quick-edit modal, multi-season breakdown, overflow fixes, Watchlist poster grid, Media Detail sidebar + tabbed layout | [x] | `ee6519e`, `e56a6b8`, `ba29bb6`, `91251d4`, `2d14704`, `ac2f983`, `7c169ce`, `e570efd`, `af5a06b`, `2351939`, `e2abac3`, `8cbe44d`, `5408003`, `1354598` |
| Globe Homepage | Interactive 3D WebGL globe homepage: color-coded media dots (movie/series/anime), country click-to-zoom, poster popovers linking to /media/:id, category-mode state, HUD placeholder slots, and the media-globe Edge Function | [x] | `e9c2be5` |
| Globe Tier 1 / Day 1 | MorphingPopover poster popovers (21st.dev, `motion`-powered, controlled open/close with Escape + click-outside dismissal) and pinned country polaroids via `react-globe.gl` html-elements layer (top-rated poster per country, tilt/hover styling, opacity/blur occlusion fades) on the CineGlobe homepage | [x] | `a53c534` |
| Globe Tier 1 / Day 2 | AnimatedTooltip country hover (21st.dev spring animation with dual emerald/sky gradient accent lines, live per-country title counts) and pulsing GlobeLiveBadge title-count pill in the top HUD row on the CineGlobe homepage | [x] | `7a9d2c8`, `d2d0977`, `82ec0cf` |
| Globe Tier 1 / Day 3 | NumberTicker (#5, `@number-flow/react`) and Base UI Drawer (#6) components, uncapped `media-globe` `totalCount` (capped `dots` + true catalog count via `parseMediaGlobeResponse`), NumberFlow rolling count in GlobeLiveBadge, and the CountryInspectorDrawer (polygon-click + "More from {country}" popover triggers, 340px/100% snap points, category pills, poster grid → /media/:id) | [x] | `31f65e9` |
| Globe Tier 1 / Batch 2 (Global HUD & Filters) | Batch 2 components #5–#8: ProfileDropdown (Radix avatar menu in the top-right HUD — Guest Explorer / display name + email header, My Watchlist / Browse / theme-toggle / Settings actions, sign-out vs sign-in footer, `z-[1000]` content); GlobeFilterDrawer (Base UI drawer behind the dock's Filter button — release-year histogram + Min/Max Year inputs adapted from the coss price-slider pattern, 0–10 rating dual-range with step 0.5 + live output, country quick-facet chips derived from loaded dots, Reset + "Show {N} titles", all URL-synced via nuqs `yearMin`/`yearMax`/`ratingMin`/`ratingMax`/`country` with `NuqsAdapter` on the react-router/v7 adapter, active-filter count badge on the dock button); media skeletons (PosterCardSkeleton / CountryDrawerSkeleton / TitleDetailSkeleton wired into TitlePage's loading branch and the CountryInspectorDrawer `loading` prop); Dice UI data-table + coss slider/histogram/dropdown registry installs with strict-mode fixes for the vendored files; globe rotation pauses while the filter drawer is open (`CineGlobe externalOverlayOpen`) | [x] | `b9e7b94` |
| Brand Rebrand (Abhinayam) | `AbhinayamLogo` brand component — Concept 2 dual-arc horizon emblem (wide shallow arc + narrower offset arc with a single point of light) + "Abhinayam" wordmark in Comfortaa 600 webfont (softly rounded geometric sans, closest to Telugu script geometry), `full`/`icon` variants, charcoal/off-white ink with electric-cyan point-of-light accent; standalone `abhinayam-icon.svg` favicon (emblem only) + `abhinayam-logo.svg` brand asset (Comfortaa embedded as base64 woff2 for standalone rendering); page title "Abhinayam — Your watchlist, mapped"; brand slots wired across HomePage (icon <`sm` / full ≥`sm`), AppShell (icon <420px / full ≥420px), AuthPage, and OnboardingPage; `CineVerseLogo` kept only as an unused legacy file | [x] | `cc321bf`, `af669ad` |
| Globe Tier 1 / Batch 3 (/browse & Trending) | Batch 3 components #9–#11 on the new public `/browse` route: `TrendingCarousel` (#9, aceternity `apple-cards-carousel` adapted into a snap-scroll momentum poster rail of portrait 2:3 cards → `/media/:id`, with a `renderCard` seam for a future 21st.dev 3D Tilt Card), `SpotlightHero` (#10, aceternity `card-spotlight` adapted into a `#1 GLOBAL / FEATURED PICK` hero — cursor-following radial mask + `CanvasRevealEffect` dot shimmer, backdrop/blurred-poster/gradient background chain, full dark & light contrast), `PlatformMarquee` (#11, magicui `marquee` pause-on-hover strip of 10 streaming platforms with tinted pill badges and a focus guard for duplicate copies); `BrowsePage` wires all three to the live `media-globe` catalog (shared `["media-globe","all"]` cache, rating→year→title ranking, `PosterCardSkeleton` loading state); Browse links wired in ProfileDropdown + AppShell nav; `@aceternity`/`@magicui` shadcn registries added with strict-mode fixes for the vendored files | [x] | `a55c4d6` |
| Title Detail Batch 4 (#12–#18) | `/media/:id` detail experience (#12–#18): `WatchNowDialog` (#12, coss `comp-317` scrollable dialog with sticky header — Stream/Rent/Buy provider tiles with TMDB-search fallback hrefs, AniList streaming links, graceful empty state, JustWatch/TMDB attribution footer); `MediaDetailsTabs` (#13, motion-primitives `AnimatedBackground` sliding-pill segmented tabs — Overview / Seasons & Episodes / Cast & Crew / Reviews — full tab a11y, `headerSlot` engagement seam, Similar folded into Overview) + `SeasonsAccordion` (#14, coss `comp-341` plus/minus morph with season posters, watched counts, and an episode-list drop-in slot); `MediaStarRating` (#15, coss `comp-171` — 1–5 stars persisted as `userScore = stars × 2` through the optimistic `upsert_watchlist_entry` mutation, guest sign-in prompt, click-to-clear) + `CastAvatarGroup` (#16, coss `comp-409` — overlapping avatars with `+N` overflow names); `MediaActionsBar` (#17, magicui `ShimmerButton` cyan-shimmer "Watch Now" CTA + "Watch Trailer" dialog) and `PageScrollProgress` (#18, magicui `scroll-progress`, cyan→emerald, mounted on `/media/:id` and `/browse`); legacy `WatchNowModal`/`TitleDetailTabs` retired to unused; shadcn installs for coss/motion-primitives/magicui registries with strict-mode fixes | [x] | `81c9255` |

---

## Upcoming Phases

| Phase | Description | Status | Commits |
|-------|-------------|--------|---------|
| Phase 3 (removed) | Map Homepage for geographic discovery — dropped before release | [x] | `077b577` |
| Phase 4 | Cloud deployment (Supabase Cloud + Vercel/Cloudflare Pages) | [ ] | |
| Phase 2C (deferred) | Chrome/Brave Browser Extension auto-tracker — deferred until after all core web, backend, and deployment phases are complete | [ ] | |

## Phase 4 Preparation (in progress)

CI workflow (`.github/workflows/ci.yml`), Vercel SPA config (`apps/web/vercel.json`), frontend env example (`apps/web/.env.example`), and deployment guide (`DEPLOYMENT.md`) are committed. The final live-deployment verification step (linking Supabase Cloud, setting secrets, deploying functions, and configuring Vercel env vars) remains unchecked until you perform it.

---

## Verification Commands

Run from the repository root:

```sh
npx pnpm typecheck
npx pnpm lint
npx pnpm test
npx pnpm build
```

Keep commits small, focused, and conventional. Stage intended files explicitly and inspect `git status` before committing.
t e s t  
  
 # #   P h a s e   5   ( B a t c h   1      C L I   I n s t a l l s )  
 |   P h a s e   |   D e s c r i p t i o n   |   S t a t u s   |   C o m m i t s   |  
 | - - - - - - - | - - - - - - - - - - - - - | - - - - - - - - | - - - - - - - - - |  
 |   P h a s e   1   |   B u i l d   C a t a l o g D a t a T a b l e . t s x   ( # 1 9   +   # 2 0 ) ,   A u t h P r i m i t i v e s . t s x   ( # 2 1   +   b o n u s   i n p u t s   +   # 2 2   A u r o r a B a c k d r o p ) ,   a p p - e m p t y - s t a t e . t s x   ( # 2 3 ) ,   a n d   E r r o r P a g e s . t s x   ( # 2 4 ) .   W i r e   i n t o   A u t h P a g e . t s x ,   / a n a l y t i c s ,   T i t l e P a g e . t s x   ( C o p y S h a r e L i n k   a d d i t i v e l y ) ,   W a t c h l i s t P a g e . t s x   ( A p p E m p t y S t a t e ) ,   a n d   A p p . t s x   ( 4 0 4   +   E r r o r B o u n d a r y ) .   |   [ x ]   |     |  
 
| Globe Tier 1 / Batch 4 (Server-Backed Filters) | Server-backed Globe + Browse filtering: HomePage passes nuqs filter params (yearMin/yearMax/atingMin/atingMax/country/category) upstream to media-globe (~300ms debounced) with ilterDotsByGlobeFilters kept as an immediate optimistic in-memory pass; media-globe/index.ts applies filters directly to TMDB discover calls and prioritizes live trending (TMDB trending/popularity + AniList trending for anime) with media_items fallback; /browse extends URL filter state to 	ype, genre, and sort with a clear/reset button; rowse-feed/index.ts accepts 	ype/genre/sort/platform, prefers AniList trending for anime with TMDB fallback, and applies TMDB trending/top_rated/newest sorting. | [x] | 

| Day 5 (Global Command Menu) | Global Command Menu (CMDK) with fuzzy search and live media search via the media-search Edge Function: command-menu.tsx base component (CommandMenu, CommandMenuItem, Kbd, fuzzyScore, highlightMatch, useCommandShortcut for Ctrl+K / ?K) ported to apps/web/src/components/ui/command-menu.tsx; GlobalCommandMenu mounted globally in AppShell (portals to document.body, keyboard navigation, focus trap & restoration, motion-reduce support); populated with live media results (debounced ~250ms), navigation links (Globe/Browse/Watchlist/Analytics/Settings), and a theme-toggle action; SearchPalette in Floating Navbar wired to open the menu. | [x] | 

| Daily Test Automation (Manual-Only) | Converted CI to workflow_dispatch (no cron/schedule); added /daily-test slash command (.opencode/commands/daily-test.md) and pnpm test:daily script; wired testing/taste skills (playwright-automation, accessibility-testing, ui-styling, visual-testing, ui-research, emil-design-eng, agentic-browser-testing, qa-start, ui-design, web-typography, color-theory) into every manual QA run; full baseline coverage across /, /browse, CMDK, /media/:id, /analytics, /watchlist, /settings and code-split route transitions. | [x] | 

| Daily Test Automation (Fixed Gaps) | Closed final gaps in pnpm test:daily / /daily-test: (1) Fixed platform logo E2E false negative � selector now detects both <img> and <svg> provider logos inside [aria-label=" Browse filters\] buttons, 24/24 PASS on Chromium vs production; (2) Added optional authenticated-session support � ensureAuthenticated() reads E2E_TEST_EMAIL / E2E_TEST_PASSWORD from .env.local, signs in via /auth, and runs full /settings (AppCombobox z-1000 + pill alignment) + /watchlist (loads + pill) checks; when no credentials, logs a clear one-line note and keeps the anonymous redirect assertion; .playwright/ added to .gitignore so no session tokens are committed. | [x] | 

| Daily Test Authentication | Fixed media-globe.env loading (reads both .env.local locations), implemented ensureAuthenticated() with full onboarding completion flow (display name + country selection), 24/24 E2E checks pass on Chromium vs production. | [x] | 
