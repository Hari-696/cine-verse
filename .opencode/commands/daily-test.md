# /daily-test — Manual Daily Test Automation

Run the full manual daily testing automation for Cine-Verse. This is a **manual-only** entry point: no cron, no scheduled triggers, no push/PR automation. Trigger it when you start your day.

## What this command does

1. **Skills check** — Loads all relevant testing/QA/taste skills before any multi-file or QA work (per AGENTS.md "Full Automation & Skill Usage"):
   - `playwright-automation` — production-grade Playwright E2E patterns (user-facing locators, auto-waiting, no `waitForTimeout`)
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

2. **Build verification** — Runs `pnpm build`, `pnpm typecheck`, `pnpm lint`, `pnpm test` (all must pass with 0 errors)

3. **Full baseline coverage** — Executes the cross-browser E2E verification (`pnpm test:e2e`) covering:
   - `/` (Globe, polaroids, starfield, server-backed filters & trending)
   - `/browse` (Trending, AniList anime, type/genre/sort/platform filters & reset)
   - Global CMDK (`Ctrl+K`, live `media-search`, keyboard nav, theme toggle)
   - `/media/:id` (metadata, streaming links, trailer/layout, MotionBreadcrumb, back-navigation)
   - `/analytics` (TiltGlowCards)
   - `/watchlist` & `/settings` (`AppCombobox`, auth-gated route behavior)
   - Code-split route transitions (0 console/chunk errors)

4. **Full viewport × theme matrix** — `e2e-verify.mjs` audits every device class in both Light & Dark themes:
   - `320×568`, `360×800`, `375×812`, `390×844`, `430×932` (mobile)
   - `768×1024`, `1024×768` (tablet)
   - `1280×720`, `1440×900`, `1920×1080`, `2560×1440` (desktop / ultrawide)
   - Routes: `/`, `/browse`, `/media/:id`, `/analytics`, `/watchlist`, `/settings`

5. **Programmatic geometry audit** — at every viewport × theme, verifies no button occlusion (center-point hit test), no unintended sibling overlap (>4px²), no horizontal overflow/off-screen clipping, and touch-target ≥24×24px (WCAG 2.5.8) on mobile.

6. **Visual screenshot capture** — representative viewports (`320px`, `390px`, `768px`, `1280px`, `1920px`, `2560px`) × Light & Dark across `/`, `/browse`, `/media/1` into `apps/web/test-results/visual/` (gitignored). Inspect with `visual-testing`, `ui-design`, and `emil-design-eng` skills; fix any real layout/overlap/responsive bugs found.

## Usage

Type `/daily-test` in the chat to run the full daily test suite manually.

Or run the E2E script directly:
```
E2E_URL=https://abhinayam-app.vercel.app pnpm test:e2e
E2E_URL=http://localhost:5173 E2E_BROWSER=chromium pnpm test:e2e
```

## Exit criteria

A green run = 0 build/typecheck/lint/test errors AND all E2E checks PASS. Any PARTIAL/FAIL result flags remaining gaps (e.g., auth-gated routes if no test session exists) for follow-up.
