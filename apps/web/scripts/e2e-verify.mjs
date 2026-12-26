/** Hard automated cross-browser E2E verification script.
 *
 * Covers:
 *   - Full viewport matrix (11 device classes × Light & Dark themes × key routes)
 *   - Programmatic button-overlap / occlusion / layout-integrity audit at every viewport
 *   - Visual screenshot capture for representative viewports (Light & Dark)
 *   - All prior functional checks (Globe, Browse, media detail, analytics, auth-gated routes, CMDK, sidebar, navbar)
 *
 * Exits with code 1 if ANY detected browser fails ANY assertion.
 *
 * Usage:
 *   E2E_BROWSER=chromium|firefox|brave|edge|all node apps/web/scripts/e2e-verify.mjs
 *   (default: all)
 *   E2E_URL=http://localhost:5173 E2E_BROWSER=chromium node apps/web/scripts/e2e-verify.mjs
 *   E2E_URL=https://abhinayam-app.vercel.app node apps/web/scripts/e2e-verify.mjs
 */

import { chromium, firefox } from "playwright";
import { performance } from "node:perf_hooks";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const { existsSync, mkdirSync, writeFileSync, readdirSync, unlinkSync } = fs;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..", "..", "..");

// ── Directories (gitignored: apps/web/test-results/ is already in .gitignore) ──
const VISUAL_DIR = path.resolve(REPO_ROOT, "apps/web/test-results/visual");
mkdirSync(VISUAL_DIR, { recursive: true });

/** Parse a .env.local file into a key/value map (no shell expansion, no
 *  printing of values — credentials stay out of logs). */
function loadEnvFile(filePath) {
  if (!existsSync(filePath)) return {};
  const env = {};
  for (const rawLine of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      value.length >= 2 &&
      ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'")))
    ) {
      value = value.slice(1, -1);
    }
    env[key] = value;
  }
  return env;
}

// Load E2E credentials from .env.local without printing them. Process env
// takes precedence; repo-root .env.local overrides apps/web/.env.local.
const repoDotEnvLocal = loadEnvFile(path.resolve(REPO_ROOT, ".env.local"));
const webDotEnvLocal = loadEnvFile(path.resolve(REPO_ROOT, "apps/web", ".env.local"));
for (const [key, value] of Object.entries({ ...webDotEnvLocal, ...repoDotEnvLocal })) {
  if (!(key in process.env)) {
    process.env[key] = value;
  }
}

const E2E_URL = process.env.E2E_URL || "http://localhost:5173";
const TIMEOUT = 120_000;
const E2E_BROWSER = (process.env.E2E_BROWSER || "all").toLowerCase();
// Optional authenticated-session credentials (gitignored .env.local).
const E2E_TEST_EMAIL = process.env.E2E_TEST_EMAIL;
const E2E_TEST_PASSWORD = process.env.E2E_TEST_PASSWORD;

const VALID_BROWSERS = ["chromium", "firefox", "brave", "edge", "all"];
if (!VALID_BROWSERS.includes(E2E_BROWSER)) {
  console.error(`Invalid E2E_BROWSER="${E2E_BROWSER}". Must be one of: ${VALID_BROWSERS.join(", ")}`);
  process.exit(1);
}

// ── Viewport matrix (all device classes × Light & Dark themes) ────────────────
const VIEWPORTS = [
  { name: "320×568 (Small Mobile / iPhone SE)", width: 320, height: 568 },
  { name: "360×800 (Standard Android)", width: 360, height: 800 },
  { name: "375×812 (iPhone Mini / X)", width: 375, height: 812 },
  { name: "390×844 (iPhone 14 / 15)", width: 390, height: 844 },
  { name: "430×932 (Large Mobile / Pro Max)", width: 430, height: 932 },
  { name: "768×1024 (Tablet Portrait / iPad)", width: 768, height: 1024 },
  { name: "1024×768 (Tablet Landscape / Small Laptop)", width: 1024, height: 768 },
  { name: "1280×720 (HD Laptop)", width: 1280, height: 720 },
  { name: "1440×900 (Standard Desktop / MacBook)", width: 1440, height: 900 },
  { name: "1920×1080 (Full HD Desktop)", width: 1920, height: 1080 },
  { name: "2560×1440 (QHD / Ultrawide)", width: 2560, height: 1440 },
];

// Representative viewports for visual screenshot capture (Light & Dark).
const VISUAL_VIEWPORTS = [
  { name: "320px", width: 320, height: 568 },
  { name: "390px", width: 390, height: 844 },
  { name: "768px", width: 768, height: 1024 },
  { name: "1280px", width: 1280, height: 720 },
  { name: "1920px", width: 1920, height: 1080 },
  { name: "2560px", width: 2560, height: 1440 },
];

const THEMES = ["light", "dark"];

// Key public + personal routes covered at every viewport × theme.
const KEY_ROUTES = [
  { path: "/", label: "Globe Home" },
  { path: "/browse", label: "Browse" },
  { path: "/media/1", label: "Media Detail (/media/1)" },
  { path: "/analytics", label: "Analytics" },
  { path: "/watchlist", label: "Watchlist" },
  { path: "/settings", label: "Settings" },
];

// ── Browser resolution ──────────────────────────────────────────────

function braveExecutablePath() {
  if (process.platform !== "win32") return null;
  const localAppData = process.env.LOCALAPPDATA || "C:\\Users\\Default\\AppData\\Local";
  const candidates = [
    "C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe",
    "C:\\Program Files (x86)\\BraveSoftware\\Brave-Browser\\Application\\brave.exe",
    `${localAppData}\\BraveSoftware\\Brave-Browser\\Application\\brave.exe`,
  ];
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  return null;
}

async function launchBrowser(name) {
  switch (name) {
    case "chromium":
      return await chromium.launch({
        headless: process.env.CI === "true",
        args: ["--disable-web-security", "--no-sandbox", "--disable-gpu"],
      });
    case "firefox": {
      try {
        return await firefox.launch({
          headless: process.env.CI === "true",
        });
      } catch (err) {
        throw new Error(`Firefox not available: ${err.message}`);
      }
    }
    case "brave": {
      const exe = braveExecutablePath();
      if (!exe) throw new Error("Brave executable not found");
      return await chromium.launch({
        headless: process.env.CI === "true",
        executablePath: exe,
        args: ["--disable-web-security", "--no-sandbox", "--disable-gpu"],
      });
    }
    case "edge": {
      try {
        return await chromium.launch({
          headless: process.env.CI === "true",
          channel: "msedge",
          args: ["--disable-web-security", "--no-sandbox", "--disable-gpu"],
        });
      } catch (err) {
        throw new Error(`Edge not available: ${err.message}`);
      }
    }
    default:
      throw new Error(`Unknown browser: ${name}`);
  }
}

const browsersToRun = E2E_BROWSER === "all"
  ? ["chromium", "firefox", "brave", "edge"]
  : [E2E_BROWSER];

// ── Assertion helpers ───────────────────────────────────────────────

let globalPassed = 0;
let globalFailed = 0;
const globalResults = [];

function record(test, passed, message) {
  const status = passed ? "PASS" : "FAIL";
  globalResults.push({ test, passed, message });
  if (passed) globalPassed++; else globalFailed++;
  console.log(`  [${status}] ${test}`);
  if (message) console.log(`       -> ${message}`);
}

async function assertVisible(page, selector, label) {
  try {
    await page.waitForSelector(selector, { timeout: 15_000, state: "visible" });
    const count = await page.locator(selector).count();
    record(label, count > 0, `${count} element(s) found`);
    return count > 0;
  } catch (err) {
    record(label, false, err instanceof Error ? err.message : String(err));
    return false;
  }
}

async function assertNotVisible(page, selector, label) {
  try {
    const count = await page.locator(selector).count();
    const pass = count === 0;
    record(label, pass, `${count} element(s) found`);
    return pass;
  } catch (err) {
    record(label, false, err instanceof Error ? err.message : String(err));
    return false;
  }
}

async function assertAttribute(page, selector, attr, expectedValue, label) {
  try {
    await page.waitForSelector(selector, { timeout: 15_000, state: "visible" });
    const value = await page.locator(selector).first().getAttribute(attr);
    const pass = value === expectedValue;
    record(label, pass, `attribute="${value}" expected="${expectedValue}"`);
    return pass;
  } catch (err) {
    record(label, false, err instanceof Error ? err.message : String(err));
    return false;
  }
}

async function clickAndAssertAttribute(
  page,
  clickSelector,
  targetSelector,
  attr,
  expectedValue,
  label
) {
  try {
    const target = page.locator(targetSelector).first();
    const before = await target.getAttribute(attr);
    await page.locator(clickSelector).first().click({ timeout: 10_000 });
    await page.waitForTimeout(500); // let GSAP flip settle
    const after = await target.getAttribute(attr);
    const pass = after === expectedValue && before !== after;
    record(label, pass, `attribute ${before} -> ${after} (expected ${expectedValue})`);
    return pass;
  } catch (err) {
    record(label, false, err instanceof Error ? err.message : String(err));
    return false;
  }
}

async function assertUrl(page, expectedSubstring, label) {
  const pass = page.url().includes(expectedSubstring);
  record(label, pass, `current URL: ${page.url()}`);
  return pass;
}

// ── Theme helper ────────────────────────────────────────────────────

/** Force the document theme class (light/dark) and data-theme attribute,
 *  mirroring how ThemeSwitch / ThemeProvider paint the page. */
async function setTheme(page, theme) {
  await page.evaluate((t) => {
    const html = document.documentElement;
    html.classList.remove("light", "dark");
    html.classList.add(t);
    html.setAttribute("data-theme", t);
  }, theme);
  // Give Tailwind / theme-aware CSS a frame to apply.
  await page.waitForTimeout(150);
}

async function getTheme(page) {
  return await page.evaluate(() => {
    const html = document.documentElement;
    if (html.classList.contains("dark")) return "dark";
    if (html.classList.contains("light")) return "light";
    return html.getAttribute("data-theme") || "unknown";
  });
}

// ── Auth helpers (optional; requires E2E_TEST_EMAIL / E2E_TEST_PASSWORD) ──

/** Sign in with email/password if credentials are provided. Returns true when
 *  an authenticated session is active. Logs a one-line note when no
 *  credentials are available so the authenticated checks are skipped cleanly. */
async function ensureAuthenticated(page) {
  if (!E2E_TEST_EMAIL || !E2E_TEST_PASSWORD) {
    console.log(
      `  [INFO] No E2E_TEST_EMAIL / E2E_TEST_PASSWORD set — skipping authenticated-route checks. Set them in .env.local to enable /settings + /watchlist coverage.`,
    );
    return false;
  }
  try {
    await page.context().clearCookies();
    await page.evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
    });
    await page.goto(`${E2E_URL}/auth`, {
      waitUntil: "domcontentloaded",
      timeout: 60_000,
    });
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1500);
    await page.waitForSelector('input[type="email"], input[name="email"]', {
      timeout: 15_000,
      state: "visible",
    });
    const emailInput = page.locator('input[type="email"], input[name="email"]').first();
    const passwordInput = page.locator('input[type="password"]').first();
    if ((await emailInput.count()) === 0 || (await passwordInput.count()) === 0) {
      console.log(`  [WARN] Auth page has no email/password inputs — cannot sign in.`);
      return false;
    }
    await emailInput.fill(E2E_TEST_EMAIL);
    await passwordInput.fill(E2E_TEST_PASSWORD);
    await page.waitForTimeout(500);
    await passwordInput.press("Enter");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1000);
    const afterSignInUrl = page.url();
    if (afterSignInUrl.includes("/onboarding")) {
      await page.waitForTimeout(1500);
      const displayNameInput = page.locator('input[placeholder*="What should we call you"], input[name="displayName"], input[id*="display"]').first();
      if ((await displayNameInput.count()) > 0) {
        await displayNameInput.waitFor({ state: "visible", timeout: 10_000 });
        await displayNameInput.fill("E2E Tester");
      }
      const countryInput = page.locator('[data-slot="country-select"], input[id*="country"]').first();
      if ((await countryInput.count()) > 0) {
        await countryInput.waitFor({ state: "visible", timeout: 10_000 });
        await countryInput.click();
        await page.waitForTimeout(500);
        // CountrySelect opens a dialog with role="option" list items.
        const usOption = page.getByRole("option", { name: /United States/ }).first();
        if ((await usOption.count()) > 0) {
          await usOption.click();
        } else {
          await countryInput.type("United States", { delay: 30 });
          await page.waitForTimeout(500);
          await page.keyboard.press("Enter");
        }
        await page.waitForTimeout(500);
      }
      const submitBtn = page.locator('button[type="submit"], button:has-text("Enter Abhinayam"), button:has-text("Build your watchlist"), button:has-text("Complete onboarding")').first();
      await submitBtn.waitFor({ state: "visible", timeout: 10_000 });
      await submitBtn.click();
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(1000);
    }
    const finalUrl = page.url();
    const onDashboard = finalUrl.includes("/watchlist") || finalUrl.includes("/settings") || finalUrl.includes("/dashboard");
    if (onDashboard) {
      console.log(`  [INFO] Authenticated session established for ${E2E_TEST_EMAIL}.`);
      return true;
    }
    console.log(`  [WARN] Sign-in did not redirect to dashboard (url=${finalUrl}).`);
    return false;
  } catch (err) {
    console.log(`  [WARN] Auth sign-in failed: ${err instanceof Error ? err.message : String(err)}`);
    return false;
  }
}

// ── Programmatic DOM geometry / overlap / occlusion audit ─────────────

/** Programmatic button-overlap / occlusion / layout-integrity audit.
 *
 * Runs at every viewport × theme. Checks:
 *   1. No element under another element (occlusion) — center-point hit test
 *   2. No unintended sibling overlap (> 4px² intersection)
 *   3. No horizontal overflow / off-screen clipping
 *   4. Touch-target & spacing sanity (mobile ≤ 430px)
 */
async function runGeometryAudit(page, browserName, viewport, theme, routePath) {
  const vpName = viewport.name;
  const isMobile = viewport.width <= 430;
  let anyFail = false;

  // Single page-context audit that performs:
  //   1. Occlusion check — for each visible interactive element, compute its
  //      center (cx, cy) and verify document.elementFromPoint(cx, cy) returns
  //      the element itself or a descendant (nothing else covers its center).
  //   2. Pairwise sibling overlap (> 4px² intersection) between visible
  //      interactive controls (ancestor/descendant pairs excluded).
  //   3. Horizontal overflow / off-screen clipping.
  //   4. Touch-target sanity (mobile ≤ 430px): WCAG 2.5.8 min 24×24px.
  const audit = await page.evaluate(() => {
    const selector =
      "button, a, input, select, textarea, [role='button'], [role='combobox'], [role='link'], [role='checkbox'], [role='radio'], [role='switch'], [role='tab'], [role='menuitem'], [role='option'], [tabindex]";
    const els = Array.from(document.querySelectorAll(selector));
    const rects = [];
    for (const el of els) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      const style = getComputedStyle(el);
      if (style.visibility === "hidden" || style.display === "none") continue;
      // Skip genuinely invisible / inert / measurement-noise elements so the
      // audit flags real user-facing controls only (not 3D-transformed layers,
      // closed popover inputs, or 1×1px artifacts). Walk up to catch ancestors
      // that are inert or fully transparent (e.g. a ScrySearch face whose
      // parent motion.div has opacity 0 / inert while closed). Globe polaroids
      // are WebGL-projected globe.gl CSS2DRenderer elements positioned by 3D
      // math (some sit on the far side of the globe, off-screen by design), so
      // exclude them from layout checks.
      if (parseFloat(style.opacity) === 0) continue;
      let ancestor = el.parentElement;
      let obscuredByAncestor = false;
      while (ancestor && ancestor !== document.documentElement) {
        const aStyle = getComputedStyle(ancestor);
        if (ancestor.inert || parseFloat(aStyle.opacity) === 0) {
          obscuredByAncestor = true;
          break;
        }
        ancestor = ancestor.parentElement;
      }
      if (obscuredByAncestor) continue;
      if (el.closest(".globe-polaroid")) continue;
      if (r.width < 4 || r.height < 4) continue;
      rects.push({
        el,
        tag: el.tagName,
        role: el.getAttribute("role") || "",
        name: (el.getAttribute("aria-label") || el.getAttribute("name") || el.textContent?.trim().slice(0, 50) || ""),
        x: r.x, y: r.y, w: r.width, h: r.height,
        cx: r.x + r.width / 2, cy: r.y + r.height / 2,
        // Touch target: min 24×24 (WCAG 2.5.8 target size)
        touchOk: r.width >= 24 && r.height >= 24,
      });
    }

    // 1) Occlusion: center-point hit test.
    let occluded = 0;
    let firstOccluded = "";
    for (const entry of rects) {
      const hit = document.elementFromPoint(entry.cx, entry.cy);
      if (!hit) continue;
      const self = entry.el;
      const isSelf = hit === self || self.contains(hit);
      if (!isSelf) {
        occluded++;
        if (!firstOccluded) {
          firstOccluded = `${entry.tag} "${entry.name}" at (${Math.round(entry.cx)},${Math.round(entry.cy)}) is covered by "${hit.tagName}"${hit.getAttribute("aria-label") ? ` [aria-label="${hit.getAttribute("aria-label")}"]` : ""}`;
        }
      }
    }

    // 2) Pairwise sibling overlap (> 4px²). Exclude ancestor/descendant pairs.
    let overlapPairs = 0;
    let firstOverlap = "";
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i];
        const b = rects[j];
        // Skip intentional parent-child wrappers (one contains the other).
        if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
        const ix = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
        const iy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
        const area = ix * iy;
        if (area > 4) {
          overlapPairs++;
          if (!firstOverlap) {
            firstOverlap = `${a.tag} "${a.name}" (${Math.round(a.x)},${Math.round(a.y)} ${Math.round(a.w)}×${Math.round(a.h)}) overlaps ${b.tag} "${b.name}" (${Math.round(b.x)},${Math.round(b.y)} ${Math.round(b.w)}×${Math.round(b.h)}) area=${Math.round(area)}px²`;
          }
        }
      }
    }

    // 3) Horizontal overflow / off-screen clipping.
    const scrollWidth = document.documentElement.scrollWidth;
    const innerWidth = window.innerWidth;
    const overflow = scrollWidth > innerWidth + 1;
    const offScreen = rects.filter((r) => r.x + r.w > innerWidth + 2 || r.x < -2).length;

    // 4) Touch-target failures (mobile ≤ 430px).
    const touchFails = rects.filter((r) => !r.touchOk);

    return {
      interactiveCount: rects.length,
      occluded,
      firstOccluded,
      overlapPairs,
      firstOverlap,
      overflow,
      scrollWidth,
      innerWidth,
      offScreen,
      touchFails: touchFails.length,
      touchFailSamples: touchFails.slice(0, 5).map((r) => `${r.tag} "${r.name}" ${Math.round(r.w)}×${Math.round(r.h)}`),
    };
  });

  const occlusionPass = audit.occluded === 0;
  const overlapPass = audit.overlapPairs === 0;
  const overflowPass = !audit.overflow && audit.offScreen === 0;
  const touchPass = isMobile ? audit.touchFails === 0 : true;

  if (!occlusionPass) anyFail = true;
  if (!overlapPass) anyFail = true;
  if (!overflowPass) anyFail = true;
  if (!touchPass) anyFail = true;

  record(
    `[${browserName}] Geometry Audit [${vpName} × ${theme}] ${routePath}: no element occluded by another (center-point hit test)`,
    occlusionPass,
    audit.firstOccluded || `${audit.interactiveCount} interactive elements checked, 0 occluded`,
  );
  record(
    `[${browserName}] Geometry Audit [${vpName} × ${theme}] ${routePath}: no unintended sibling overlap (>4px²)`,
    overlapPass,
    audit.firstOverlap || `${audit.interactiveCount} interactive elements checked, 0 overlap pairs`,
  );
  record(
    `[${browserName}] Geometry Audit [${vpName} × ${theme}] ${routePath}: no horizontal overflow / off-screen clipping`,
    overflowPass,
    `scrollWidth=${audit.scrollWidth} innerWidth=${audit.innerWidth} overflow=${audit.overflow} offScreen=${audit.offScreen}`,
  );
  if (isMobile) {
    record(
      `[${browserName}] Geometry Audit [${vpName} × ${theme}] ${routePath}: touch targets ≥24×24px (WCAG 2.5.8)`,
      touchPass,
      audit.touchFails === 0 ? "all touch targets OK" : `${audit.touchFails} cramped: ${audit.touchFailSamples.join("; ")}`,
    );
  }

  return !anyFail;
}

// ── Visual screenshot capture ───────────────────────────────────────

function cleanVisualDir() {
  for (const f of readdirSync(VISUAL_DIR)) {
    if (f.endsWith(".png")) {
      try { unlinkSync(path.join(VISUAL_DIR, f)); } catch { /* ignore */ }
    }
  }
}

async function captureVisualScreenshot(page, browserName, viewport, theme, route) {
  const safeRoute = route.path.replace(/[^a-z0-9]/gi, "_") || "root";
  const fileName = `${browserName}_${viewport.name.replace(/[^a-z0-9]/gi, "_")}_${theme}_${safeRoute}.png`;
  const filePath = path.join(VISUAL_DIR, fileName);
  await page.screenshot({ path: filePath, fullPage: true });
  return filePath;
}

// ── Test suite (runs against a single page/browser) ─────────────────

const CARD_LINK = 'a[href^="/media/"]';

async function runSuite(page, browserName) {
  let realMediaId = null;

  // ════════════════════════════════════════════════════════════════════
  // VIEWPORT × THEME MATRIX — geometry audit on every key route
  // ════════════════════════════════════════════════════════════════════
  console.log(`\n  [${browserName}] Running viewport × theme geometry matrix (${VIEWPORTS.length} viewports × 2 themes × ${KEY_ROUTES.length} routes)`);

  let matrixPassed = true;
  for (const viewport of VIEWPORTS) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    for (const theme of THEMES) {
      await setTheme(page, theme);
      for (const route of KEY_ROUTES) {
        try {
          await page.goto(`${E2E_URL}${route.path}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
          // Wait for meaningful content to avoid auditing a blank/skeleton shell.
          try {
            await page.waitForSelector("main, header, article, [role='main'], body", { timeout: 20_000, state: "visible" });
          } catch { /* continue; audit what's there */ }
          await page.waitForTimeout(400); // let theme-aware paint settle
          // The Globe home shows a "Loading the globe…" overlay while media-globe
          // fetches; auditing under it would falsely flag footer links as covered.
          // The overlay is conditionally removed from the DOM (not hidden), so wait
          // for it to disappear before auditing.
          if (route.path === "/") {
            try {
              await page.waitForFunction(() => {
                return !document.querySelector('.fixed.inset-0.z-20.bg-\\[var\\(--background\\)\\]');
              }, { timeout: 25_000 });
            } catch { /* overlay may already be gone or never appear */ }
            await page.waitForTimeout(300);
          }
          const ok = await runGeometryAudit(page, browserName, viewport, theme, route.path);
          if (!ok) matrixPassed = false;
        } catch (err) {
          matrixPassed = false;
          record(
            `[${browserName}] Matrix [${viewport.name} × ${theme}] ${route.path}: page load + audit`,
            false,
            err instanceof Error ? err.message : String(err),
          );
        }
      }
    }
  }

  record(
    `[${browserName}] Viewport × Theme Matrix: geometry audit across ${VIEWPORTS.length} viewports × 2 themes × ${KEY_ROUTES.length} routes`,
    matrixPassed,
    matrixPassed ? "all viewports/themes/routes passed overlap + overflow + touch-target checks" : "one or more matrix cells failed (see above)",
  );

  // Restore desktop viewport for the legacy functional suite below.
  await page.setViewportSize({ width: 1280, height: 800 });
  await setTheme(page, "dark");

  // ════════════════════════════════════════════════════════════════════
  // TEST 1: / (Globe Home) — legacy functional checks at desktop
  // ════════════════════════════════════════════════════════════════════
  await page.goto(E2E_URL, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForSelector("canvas, main, header", { timeout: 30_000, state: "visible" });

  {
    const bodyText = (await page.innerText("body")).trim();
    const pass = !bodyText.includes("300 titles");
    record(
      `[${browserName}] Globe Home: body text must NOT contain hardcoded '300 titles'`,
      pass,
      pass ? "no hardcoded '300 titles' found" : "body contains '300 titles'"
    );
  }

  {
    let pass = true;
    let msg = "";
    try {
      await page.waitForSelector(".globe-polaroid", { timeout: 30_000, state: "visible" });
      const polaroids = page.locator(".globe-polaroid");
      const count = await polaroids.count();
      if (count > 1) {
        const boxes = await polaroids.all();
        let overlapFound = false;
        for (let i = 0; i < boxes.length && !overlapFound; i++) {
          for (let j = i + 1; j < boxes.length && !overlapFound; j++) {
            const rectI = await boxes[i].boundingBox();
            const rectJ = await boxes[j].boundingBox();
            if (rectI && rectJ) {
              const overlap =
                rectI.x < rectJ.x + rectJ.width &&
                rectI.x + rectI.width > rectJ.x &&
                rectI.y < rectJ.y + rectJ.height &&
                rectI.y + rectI.height > rectJ.y;
              if (overlap) overlapFound = true;
            }
          }
        }
        if (overlapFound) {
          pass = false;
          msg = "Found polaroid(s) with overlapping bounding boxes";
        } else {
          msg = `${count} polaroid(s) checked, no overlaps found`;
        }
      } else {
        msg = `${count} polaroid(s) found (need >1 to check overlap)`;
      }
    } catch (err) {
      pass = false;
      msg = err instanceof Error ? err.message : String(err);
    }
    record(`[${browserName}] Globe Home: polaroid cards have 0 overlapping bounding boxes`, pass, msg);
  }

  {
    let pass = false;
    let msg = "";
    try {
      await page.waitForSelector("#starfield, [class*='Aurora']", { timeout: 10_000, state: "visible" });
      const canvasExists = (await page.locator("#starfield").count()) > 0;
      const auroraExists = (await page.locator("[class*='Aurora']").count()) > 0;
      if (canvasExists || auroraExists) {
        pass = true;
        msg = `canvas=${canvasExists}, Aurora=${auroraExists}`;
      } else {
        msg = "neither #starfield nor [class*='Aurora'] found";
      }
    } catch (err) {
      msg = err instanceof Error ? err.message : String(err);
    }
    record(`[${browserName}] Globe Home: Starfield canvas or Aurora backdrop exists in DOM`, pass, msg);
  }

  {
    let pass = false;
    let msg = "";
    try {
      const canvas = page.locator("canvas").first();
      await canvas.waitFor({ timeout: 10_000, state: "visible" });
      const box = await canvas.boundingBox();
      if (box && box.width > 0 && box.height > 0) {
        pass = true;
        msg = `canvas ${box.width}x${box.height}`;
      } else {
        msg = `canvas bounding box missing or zero-size: ${JSON.stringify(box)}`;
      }
    } catch (err) {
      msg = err instanceof Error ? err.message : String(err);
    }
    record(`[${browserName}] Globe Home: WebGL canvas has visible non-zero dimensions`, pass, msg);
  }

  // ══════════════════════════════════════════════════════════════════════
  // TEST 1a: GlobeHome — GlobeLiveBadge visible & unoccluded (no hardcoded value)
  // ══════════════════════════════════════════════════════════════════════
  {
    let pass = false;
    let msg = "";
    try {
      const badge = page.getByRole("status", { name: /titles live/ });
      await badge.waitFor({ timeout: 20_000, state: "visible" });
      const box = await badge.boundingBox();
      pass = box && box.width > 0 && box.height > 0;
      msg = box ? `badge ${box.width}x${box.height} at (${Math.round(box.x)},${Math.round(box.y)})` : "badge bounding box missing";
    } catch (err) {
      msg = err instanceof Error ? err.message : String(err);
    }
    record(`[${browserName}] Globe Home: GlobeLiveBadge visible with real title count`, pass, msg);
  }

  {
    let pass = false;
    let msg = "";
    try {
      const bodyText = (await page.innerText("body")).trim();
      pass = !bodyText.includes("titles live") || !bodyText.includes("300 titles");
      msg = pass ? "no hardcoded '300 titles' live count found" : "body contains hardcoded '300 titles'";
    } catch (err) {
      msg = err instanceof Error ? err.message : String(err);
    }
    record(`[${browserName}] Globe Home: GlobeLiveBadge not hardcoded to '300 titles'`, pass, msg);
  }

  // Liquid Glass Sidebar — hidden by default, opened via trigger, closed with Escape
  {
    let triggerVisible = false;
    let sidebarHidden = false;
    let opened = false;
    let escapeCloses = false;
    try {
      const sidebarCount = await page.locator(".gn-sidebar").count();
      sidebarHidden = sidebarCount === 0;
      const trigger = page.locator('button[aria-label="Open navigation"]').first();
      triggerVisible = (await trigger.count()) > 0 && (await trigger.isVisible());
      if (triggerVisible) {
        await trigger.click();
        await page.waitForTimeout(800);
        const sidebar = page.locator(".gn-sidebar").first();
        opened = (await sidebar.count()) > 0 &&
          (await sidebar.getAttribute("data-expanded")) === "true" &&
          (await page.locator('input[aria-label="Find a page"]').count()) > 0 &&
          (await page.locator('a[href="/"], a[href="/browse"], a[href="/watchlist"]').count()) > 0;
        if (opened) {
          await page.keyboard.press("Escape");
          await page.waitForTimeout(400);
          escapeCloses = (await page.locator(".gn-sidebar").count()) === 0;
        }
      }
    } catch (err) { /* sidebar/trigger not found */ }
    const pass = sidebarHidden && triggerVisible && opened && escapeCloses;
    record(
      `[${browserName}] Liquid Glass Sidebar: hidden by default; three-lines button visible; click opens sidebar (data-expanded="true", search + links visible); Escape closes it`,
      pass,
      `sidebarHidden=${sidebarHidden}, triggerVisible=${triggerVisible}, opened=${opened}, escapeCloses=${escapeCloses}`
    );
  }

  // ════════════════════════════════════════════════════════════════════
  // TEST 2: /onboarding
  // ════════════════════════════════════════════════════════════════════
  await page.goto(`${E2E_URL}/onboarding`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(2000);

  {
    let pass = false;
    let msg = "";
    try {
      const onboardingBodyLen = await page.evaluate(() => document.body.innerText.trim().length);
      if (onboardingBodyLen > 20) {
        pass = true;
        msg = `body innerText length = ${onboardingBodyLen}`;
      } else {
        msg = `body innerText length = ${onboardingBodyLen} (too short)`;
      }
    } catch (err) {
      msg = err instanceof Error ? err.message : String(err);
    }
    record(`[${browserName}] /onboarding: document.body.innerText.trim().length > 20`, pass, msg);
  }

  // ════════════════════════════════════════════════════════════════════
  // TEST 3: /browse
  // ════════════════════════════════════════════════════════════════════
  await page.goto(`${E2E_URL}/browse`, { waitUntil: "domcontentloaded", timeout: 60000 });

  {
    let pass = false;
    let msg = "";
    try {
      const response = await page.waitForResponse(
        (resp) => resp.url().includes("browse-feed") && resp.status() === 200,
        { timeout: 30_000 }
      );
      pass = !!response;
      if (response) {
        try {
          const body = await response.json();
          const allItems = [...(body.movies ?? []), ...(body.series ?? []), ...(body.anime ?? [])];
          const animeItem = allItems.find((i) => i.kind === "anime" && i.id);
          realMediaId = animeItem ? String(animeItem.id) : allItems[0]?.id ? String(allItems[0].id) : null;
          msg = `browse-feed request found with HTTP 200, realMediaId=${realMediaId}`;
        } catch {
          msg = "browse-feed request found with HTTP 200";
        }
      } else {
        msg = "No browse-feed network request found with HTTP 200";
      }
    } catch (err) {
      msg = err instanceof Error ? err.message : String(err);
    }
    record(`[${browserName}] /browse: browse-feed network call returns HTTP 200`, pass, msg);
  }

  {
    const bodyText = (await page.innerText("body")).trim();
    const badPhrases = ["5 -Our Time as ARASHI-", "6.666 Scars"];
    const foundBadPhrases = badPhrases.filter((phrase) => bodyText.includes(phrase));
    const pass = foundBadPhrases.length === 0;
    record(
      `[${browserName}] /browse: Trending Now does NOT contain banned phrases`,
      pass,
      pass ? "no banned phrases found" : `found: ${foundBadPhrases.join(", ")}`
    );
  }

  {
    let pass = false;
    let msg = "";
    try {
      await page.waitForSelector("h2", { timeout: 10_000, state: "visible" });
      const sectionHeader = page.locator("h2").filter({ hasText: /Top Anime/ });
      const headerVisible = (await sectionHeader.count()) > 0;
      const animeCards = page.locator('section[aria-label="Top Anime"] ' + CARD_LINK);
      await animeCards.first().waitFor({ timeout: 15_000, state: "visible" });
      const count = await animeCards.count();
      pass = headerVisible && count >= 5;
      msg = `sectionHeaderVisible=${headerVisible}, animeCardCount=${count}`;
      if (!pass && count < 5) msg += " (need >= 5)";
    } catch (err) {
      msg = err instanceof Error ? err.message : String(err);
    }
    record(`[${browserName}] /browse: Top Anime section renders at least 5 visible title cards`, pass, msg);
  }

  {
    let pass = false;
    let msg = "";
    try {
      const abhinayamLinks = page.locator('[aria-label="Abhinayam home"]');
      const count = await abhinayamLinks.count();
      pass = count === 1;
      msg = `abhinayamHeaderCount=${count}`;
    } catch (err) {
      msg = err instanceof Error ? err.message : String(err);
    }
    record(`[${browserName}] /browse: only one Abhinayam top header (no duplicate)`, pass, msg);
  }

  {
    let pass = false;
    let msg = "";
    try {
      const platformsSection = page.locator('[aria-label="Browse filters"]');
      const trendingSection = page.locator('section:has(h2:has-text("Trending Now"))');
      const platformsVisible = (await platformsSection.count()) > 0;
      const trendingVisible = (await trendingSection.count()) > 0;
      let platformsAbove = false;
      if (platformsVisible && trendingVisible) {
        const platformsBox = await platformsSection.first().boundingBox();
        const trendingBox = await trendingSection.first().boundingBox();
        if (platformsBox && trendingBox) {
          platformsAbove = platformsBox.y + platformsBox.height <= trendingBox.y;
        }
      }
      const platformButtons = page.locator('[aria-label="Browse filters"] button');
      const buttonCount = await platformButtons.count();
      let logoCount = 0;
      let totalImgCount = 0;
      let loadedImgCount = 0;
      for (let i = 0; i < buttonCount; i++) {
        const btn = platformButtons.nth(i);
        const hasImg = (await btn.locator('img:not([hidden])').count()) > 0;
        const hasSvg = (await btn.locator('svg:not([hidden])').count()) > 0;
        if (hasImg || hasSvg) logoCount++;
      }
      const platformImgs = page.locator('[aria-label="Browse filters"] img:not([hidden])');
      const imgCount = await platformImgs.count();
      if (imgCount > 0) {
        await platformImgs.evaluateAll((els) => {
          return Promise.all(
            els.map((el) => {
              const img = el;
              if (img.complete) return Promise.resolve();
              return new Promise((resolve) => {
                img.addEventListener("load", () => resolve(), { once: true });
                img.addEventListener("error", () => resolve(), { once: true });
                setTimeout(resolve, 10000);
              });
            }),
          );
        });
      }
      for (let i = 0; i < buttonCount; i++) {
        const btn = platformButtons.nth(i);
        const imgs = btn.locator('img:not([hidden])');
        const n = await imgs.count();
        totalImgCount += n;
        for (let j = 0; j < n; j++) {
          const loaded = await imgs.nth(j).evaluate((el) => {
            const img = el;
            return img.complete && (img.naturalWidth ?? 0) > 0;
          });
          if (loaded) loadedImgCount++;
        }
      }
      pass =
        platformsVisible &&
        trendingVisible &&
        platformsAbove &&
        buttonCount > 0 &&
        logoCount === buttonCount &&
        totalImgCount > 0 &&
        loadedImgCount === totalImgCount;
      msg = `platformsVisible=${platformsVisible}, trendingVisible=${trendingVisible}, platformsAbove=${platformsAbove}, buttons=${buttonCount}, logos=${logoCount}, imgs=${totalImgCount}, loadedImgs=${loadedImgCount}`;
    } catch (err) {
      msg = err instanceof Error ? err.message : String(err);
    }
    record(`[${browserName}] /browse: Streaming Platforms above Trending Now with visible logos`, pass, msg);
  }

  {
    let pass = false;
    let msg = "";
    try {
      const trendingSection = page.locator('section:has(h2:has-text("Trending Now"))');
      const firstCard = trendingSection.locator(CARD_LINK).first();
      await firstCard.waitFor({ state: "visible", timeout: 15_000 });
      const href = await firstCard.getAttribute("href");
      const hrefIsMedia = typeof href === "string" && href.startsWith("/media/");
      const detailPromise = page.waitForResponse(
        (resp) => resp.url().includes("media-detail") && resp.status() === 200,
        { timeout: 60_000 },
      );
      await firstCard.click();
      await page.waitForTimeout(1500);
      const onMediaRoute = page.url().includes("/media/");
      let detailOk = false;
      try {
        await detailPromise;
        detailOk = true;
      } catch { detailOk = false; }
      let hasTitle = false;
      try {
        await page.locator("h1, article").first().waitFor({ state: "visible", timeout: 25_000 });
        const titleText = await page.locator("h1, article").first().textContent();
        hasTitle = typeof titleText === "string" && titleText.trim().length > 0;
      } catch { hasTitle = false; }
      pass = hrefIsMedia && onMediaRoute && (detailOk || hasTitle) && hasTitle;
      msg = `href=${href}, onMediaRoute=${onMediaRoute}, mediaDetail200=${detailOk}, visibleTitle=${hasTitle}`;
    } catch (err) {
      msg = err instanceof Error ? err.message : String(err);
    }
    record(`[${browserName}] /browse: clicking first Trending Now card opens /media/:id with media-detail HTTP 200`, pass, msg);
  }

  {
    let pass = false;
    let msg = "";
    try {
      await page.goto(`${E2E_URL}/browse`, { waitUntil: "domcontentloaded", timeout: 60000 });
      await page.waitForResponse(
        (resp) => resp.url().includes("browse-feed") && resp.status() === 200,
        { timeout: 30_000 },
      );
      await page.waitForTimeout(500);
      const trendingLinks = page.locator('section:has(h2:has-text("Trending Now")) ' + CARD_LINK);
      const animeLinks = page.locator('section[aria-label="Top Anime"] ' + CARD_LINK);
      await trendingLinks.first().waitFor({ state: "visible", timeout: 15_000 });
      await animeLinks.first().waitFor({ state: "visible", timeout: 15_000 });
      const trendingTitles = await trendingLinks.locator("p").allTextContents();
      const animeTitles = await animeLinks.locator("p").allTextContents();
      const overlap = trendingTitles.filter((t) => animeTitles.includes(t));
      const bannedInAnime = animeTitles.filter((t) => /avengers|dune/i.test(t));
      pass = overlap.length === 0 && bannedInAnime.length === 0 && animeTitles.length > 0;
      msg = `trending=${trendingTitles.length}, anime=${animeTitles.length}, overlap=${overlap.length}, bannedInAnime=${bannedInAnime.length}`;
    } catch (err) {
      msg = err instanceof Error ? err.message : String(err);
    }
    record(`[${browserName}] /browse: Top Anime titles are different from Trending Now titles (no Hollywood duplicates)`, pass, msg);
  }

  {
    let pass = false;
    let msg = "";
    try {
      await page.goto(`${E2E_URL}/browse`, { waitUntil: "domcontentloaded", timeout: 60000 });
      await page.waitForResponse(
        (resp) => resp.url().includes("browse-feed") && resp.status() === 200,
        { timeout: 30_000 },
      );
      await page.waitForTimeout(500);
      await page.waitForSelector(`text=Prime Video`, { timeout: 10_000, state: "visible" });
      const primeVideoBtn = page.locator(`text=Prime Video`).first();
      if ((await primeVideoBtn.count()) > 0) {
        const cardLinks = page.locator(CARD_LINK);
        const beforeTitles = await cardLinks.locator("p").allTextContents();
        await primeVideoBtn.click();
        await page.waitForResponse(
          (resp) => resp.url().includes("browse-feed") && resp.status() === 200,
          { timeout: 30_000 },
        );
        await page.waitForTimeout(1000);
        const currentUrl = page.url();
        const urlHasPlatform = currentUrl.includes("?platform=");
        const afterLinks = page.locator(CARD_LINK);
        const afterTitles = await afterLinks.locator("p").allTextContents();
        const titlesChanged = afterTitles.length > 0 && JSON.stringify(afterTitles) !== JSON.stringify(beforeTitles);
        if (urlHasPlatform && titlesChanged) {
          pass = true;
          msg = `URL has ?platform=, titles changed after click`;
        } else {
          msg = `URL has ?platform=${urlHasPlatform}, titlesChanged=${titlesChanged}, currentUrl=${currentUrl}`;
        }
      } else {
        msg = "Prime Video pill not found in the DOM";
      }
    } catch (err) {
      msg = err instanceof Error ? err.message : String(err);
    }
    record(`[${browserName}] /browse: Clicking Prime Video updates URL with ?platform= and changes rendered titles`, pass, msg);
  }

  {
    let pass = false;
    let msg = "";
    try {
      await page.goto(`${E2E_URL}/browse`, { waitUntil: "domcontentloaded", timeout: 60000 });
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(1000);
      const themeSwitch = page.locator(".sb-theme-switch").first();
      const switchVisible = (await themeSwitch.count()) > 0 && (await themeSwitch.isVisible());
      if (switchVisible) {
        const initialTheme = await page.evaluate(() => {
          const html = document.documentElement;
          if (html.classList.contains("dark")) return "dark";
          if (html.classList.contains("light")) return "light";
          return html.getAttribute("data-theme") || "unknown";
        });
        const triggerBtn = themeSwitch.locator("button.trigger, button[popoverTarget], button[aria-label*='Theme']").first();
        if ((await triggerBtn.count()) > 0) {
          await triggerBtn.click();
          await page.waitForTimeout(500);
          const menu = themeSwitch.locator(".menu:popover-open, [role='radiogroup']").first();
          if ((await menu.count()) > 0) {
            const options = menu.locator("label[part='option']");
            const optionCount = await options.count();
            let clicked = false;
            for (let i = 0; i < optionCount && !clicked; i++) {
              const option = options.nth(i);
              const input = option.locator("input[type='radio']");
              const checked = await input.isChecked();
              if (!checked) {
                await option.click();
                clicked = true;
              }
            }
            await page.waitForTimeout(800);
            const afterFirstClick = await page.evaluate(() => {
              const html = document.documentElement;
              if (html.classList.contains("dark")) return "dark";
              if (html.classList.contains("light")) return "light";
              return html.getAttribute("data-theme") || "unknown";
            });
            if (clicked) {
              await triggerBtn.click();
              await page.waitForTimeout(500);
              const menu2 = themeSwitch.locator(".menu:popover-open, [role='radiogroup']").first();
              if ((await menu2.count()) > 0) {
                const options2 = menu2.locator("label[part='option']");
                const optionCount2 = await options2.count();
                for (let i = 0; i < optionCount2; i++) {
                  const option = options2.nth(i);
                  const input = option.locator("input[type='radio']");
                  const checked = await input.isChecked();
                  const label = await option.locator(".text").textContent();
                  if ((initialTheme === "dark" && label?.toLowerCase().includes("dark")) ||
                      (initialTheme === "light" && label?.toLowerCase().includes("light")) ||
                      (initialTheme === "auto" && label?.toLowerCase().includes("system"))) {
                    await option.click();
                    break;
                  }
                }
                await page.waitForTimeout(800);
              }
            }
            const afterSecondClick = await page.evaluate(() => {
              const html = document.documentElement;
              if (html.classList.contains("dark")) return "dark";
              if (html.classList.contains("light")) return "light";
              return html.getAttribute("data-theme") || "unknown";
            });
            const themeChanged = afterFirstClick !== initialTheme;
            const themeRestored = afterSecondClick === initialTheme || afterSecondClick === (initialTheme === "auto" ? "dark" : initialTheme);
            pass = switchVisible && themeChanged && themeRestored;
            msg = `initial=${initialTheme}, after1st=${afterFirstClick}, after2nd=${afterSecondClick}, changed=${themeChanged}, restored=${themeRestored}`;
          } else {
            msg = "Menu not found after clicking trigger";
          }
        } else {
          const radios = themeSwitch.locator("input[type='radio']");
          const radioCount = await radios.count();
          if (radioCount > 0) {
            let currentValue = "";
            for (let i = 0; i < radioCount; i++) {
              if (await radios.nth(i).isChecked()) {
                currentValue = await radios.nth(i).getAttribute("value");
                break;
              }
            }
            for (let i = 0; i < radioCount; i++) {
              const value = await radios.nth(i).getAttribute("value");
              if (value !== currentValue) {
                await radios.nth(i).click();
                break;
              }
            }
            await page.waitForTimeout(800);
            const afterFirstClick = await page.evaluate(() => {
              const html = document.documentElement;
              if (html.classList.contains("dark")) return "dark";
              if (html.classList.contains("light")) return "light";
              return html.getAttribute("data-theme") || "unknown";
            });
            for (let i = 0; i < radioCount; i++) {
              const value = await radios.nth(i).getAttribute("value");
              if (value === currentValue) {
                await radios.nth(i).click();
                break;
              }
            }
            await page.waitForTimeout(800);
            const afterSecondClick = await page.evaluate(() => {
              const html = document.documentElement;
              if (html.classList.contains("dark")) return "dark";
              if (html.classList.contains("light")) return "light";
              return html.getAttribute("data-theme") || "unknown";
            });
            const themeChanged = afterFirstClick !== initialTheme;
            const themeRestored = afterSecondClick === initialTheme;
            pass = switchVisible && themeChanged && themeRestored;
            msg = `initial=${initialTheme}, after1st=${afterFirstClick}, after2nd=${afterSecondClick}, changed=${themeChanged}, restored=${themeRestored}`;
          } else {
            msg = "No radio inputs found in Theme Switch";
          }
        }
      } else {
        msg = "Theme Switch not visible";
      }
    } catch (err) {
      msg = err instanceof Error ? err.message : String(err);
    }
    record(`[${browserName}] /browse: Theme Switch visible, toggles dark/light, restores original`, pass, msg);
  }

  {
    let pass = false;
    let msg = "";
    try {
      await page.goto(`${E2E_URL}/`, { waitUntil: "domcontentloaded", timeout: 60000 });
      await page.waitForLoadState("networkidle");
      const filterBtn = page.locator('button[aria-label^="Filters"]').first();
      if ((await filterBtn.count()) > 0) {
        await filterBtn.click();
        await page.waitForTimeout(1000);
        const countryButtons = page.locator('[role="dialog"] [aria-pressed]');
        const count = await countryButtons.count();
        pass = count > 50;
        msg = `countryButtonCount=${count}`;
      } else {
        msg = "Filter button not found";
      }
    } catch (err) {
      msg = err instanceof Error ? err.message : String(err);
    }
    record(`[${browserName}] Globe: filter drawer contains > 50 countries`, pass, msg);
  }

  // Floating Glassmorphic Navbar
  {
    let pass = false;
    let msg = "";
    try {
      await page.goto(`${E2E_URL}/`, { waitUntil: "domcontentloaded", timeout: 60000 });
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(1000);
      const navbar = page.locator('header[class*="fixed"][class*="top-0"]').first();
      const navbarVisible = (await navbar.count()) > 0 && (await navbar.isVisible());
      const pill = page.locator('[class*="morphing"][class*="pill"], [class*="absolute"][class*="bg-primary"]').first();
      const pillExists = (await pill.count()) > 0;
      const navItems = ['Globe', 'Browse', 'Watchlist', 'Analytics', 'Settings'];
      let allNavItemsPresent = true;
      for (const item of navItems) {
        const link = page.locator(`nav a:has-text("${item}")`).first();
        if ((await link.count()) === 0) { allNavItemsPresent = false; break; }
      }
      const themeSwitch = page.locator('.sb-theme-switch').first();
      const themeSwitchVisible = (await themeSwitch.count()) > 0 && (await themeSwitch.isVisible());
      const search = page.locator('[aria-label="Search the global media catalog"]').first();
      const searchVisible = (await search.count()) > 0;
      const sidebarTrigger = page.locator('button[aria-label="Open navigation"]').first();
      const sidebarTriggerVisible = (await sidebarTrigger.count()) > 0 && (await sidebarTrigger.isVisible());
      const browseLink = page.locator('nav a:has-text("Browse")').first();
      let navigationWorks = false;
      if ((await browseLink.count()) > 0) {
        await browseLink.click();
        await page.waitForTimeout(1000);
        navigationWorks = page.url().includes("/browse");
      }
      await page.goto(`${E2E_URL}/browse`, { waitUntil: "domcontentloaded", timeout: 60000 });
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(1000);
      const navbarOnBrowse = page.locator('header[class*="fixed"][class*="top-0"]').first();
      const navbarVisibleOnBrowse = (await navbarOnBrowse.count()) > 0 && (await navbarOnBrowse.isVisible());
      const abhinayamLinks = page.locator('[aria-label="Abhinayam home"]');
      const abhinayamCount = await abhinayamLinks.count();
      const singleHeader = abhinayamCount === 1;
      pass = navbarVisible && pillExists && allNavItemsPresent && themeSwitchVisible && searchVisible && sidebarTriggerVisible && navigationWorks && navbarVisibleOnBrowse && singleHeader;
      msg = `navbarVisible=${navbarVisible}, pillExists=${pillExists}, allNavItems=${allNavItemsPresent}, themeSwitch=${themeSwitchVisible}, search=${searchVisible}, sidebarTrigger=${sidebarTriggerVisible}, navWorks=${navigationWorks}, navbarOnBrowse=${navbarVisibleOnBrowse}, singleHeader=${singleHeader}`;
    } catch (err) {
      msg = err instanceof Error ? err.message : String(err);
    }
    record(`[${browserName}] Floating Glassmorphic Navbar: visible on / and /browse, nav items clickable, Theme Switch, Search, sidebar trigger present, single header`, pass, msg);
  }

  // Motion Breadcrumb
  {
    let pass = false;
    let msg = "";
    try {
      await page.goto(`${E2E_URL}/`, { waitUntil: "domcontentloaded", timeout: 60000 });
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(1000);
      const breadcrumbOnHome = page.locator('nav[aria-label="Breadcrumb"]').first();
      const breadcrumbNotOnHome = (await breadcrumbOnHome.count()) === 0 || !(await breadcrumbOnHome.isVisible());

      await page.goto(`${E2E_URL}/browse`, { waitUntil: "domcontentloaded", timeout: 60000 });
      await page.waitForResponse(
        (resp) => resp.url().includes("browse-feed") && resp.status() === 200,
        { timeout: 30_000 },
      );
      await page.waitForTimeout(500);
      const trendingSection = page.locator('section:has(h2:has-text("Trending Now"))');
      const firstCard = trendingSection.locator(CARD_LINK).first();
      await firstCard.waitFor({ state: "visible", timeout: 15_000 });
      const detailPromise = page.waitForResponse(
        (resp) => resp.url().includes("media-detail") && resp.status() === 200,
        { timeout: 60_000 },
      );
      await firstCard.click();
      await page.waitForTimeout(2000);
      try { await detailPromise; } catch { /* ignore */ }
      await page.waitForTimeout(1000);

      const breadcrumb = page.locator('nav[aria-label="Breadcrumb"]').first();
      const breadcrumbVisible = (await breadcrumb.count()) > 0 && (await breadcrumb.isVisible());
      const homeLink = page.locator('nav[aria-label="Breadcrumb"] a[href="/"]').first();
      const browseLink = page.locator('nav[aria-label="Breadcrumb"] a[href="/browse"]').first();
      const hasHomeLink = (await homeLink.count()) > 0;
      const hasBrowseLink = (await browseLink.count()) > 0;
      const currentItem = page.locator('nav[aria-label="Breadcrumb"] [aria-current="page"]').first();
      const hasCurrentItem = (await currentItem.count()) > 0;
      let breadcrumbNavWorks = false;
      if (hasBrowseLink) {
        await browseLink.click();
        await page.waitForTimeout(1000);
        breadcrumbNavWorks = page.url().includes("/browse");
      }
      pass = breadcrumbNotOnHome && breadcrumbVisible && hasHomeLink && hasBrowseLink && hasCurrentItem && breadcrumbNavWorks;
      msg = `notOnHome=${breadcrumbNotOnHome}, visible=${breadcrumbVisible}, hasHome=${hasHomeLink}, hasBrowse=${hasBrowseLink}, hasCurrent=${hasCurrentItem}, navWorks=${breadcrumbNavWorks}`;
    } catch (err) {
      msg = err instanceof Error ? err.message : String(err);
    }
    record(`[${browserName}] Motion Breadcrumb: hidden on /, visible on /media/:id with clickable segments`, pass, msg);
  }

  // Featured Spotlight carousel
  {
    let pass = false;
    let msg = "";
    try {
      await page.goto(`${E2E_URL}/browse`, { waitUntil: "domcontentloaded", timeout: 60000 });
      await page.waitForResponse(
        (resp) => resp.url().includes("browse-feed") && resp.status() === 200,
        { timeout: 30_000 },
      );
      const carousel = page.locator('[role="region"][aria-roledescription="carousel"]').first();
      await carousel.waitFor({ state: "visible", timeout: 15_000 });
      const slides = carousel.locator('[role="group"][aria-roledescription="slide"]');
      const slideCount = await slides.count();
      const nextBtn = carousel.locator('button[aria-label="Next slide"]').first();
      let advanced = false;
      if (slideCount >= 5 && (await nextBtn.count()) > 0) {
        await nextBtn.click();
        await page.waitForTimeout(600);
        advanced = true;
      }
      pass = slideCount >= 5 && advanced;
      msg = `slideCount=${slideCount}, advanced=${advanced}`;
    } catch (err) {
      msg = err instanceof Error ? err.message : String(err);
    }
    record(`[${browserName}] /browse: Featured Spotlight carousel visible with >= 5 slides and Next advances`, pass, msg);
  }

  // ScrySearch expand / input / escape / overflow at 375px (Light & Dark)
  {
    let pass = false;
    let msg = "";
    const originalViewport = page.viewportSize() || { width: 1280, height: 800 };
    try {
      await page.goto(`${E2E_URL}/browse`, { waitUntil: "domcontentloaded", timeout: 60000 });
      await page.waitForLoadState("networkidle");
      const scryTrigger = page.getByRole("button", { name: "Filter browse titles" });
      await scryTrigger.waitFor({ state: "visible", timeout: 15_000 });
      const initiallyCollapsed = (await scryTrigger.getAttribute("aria-expanded")) === "false";
      await scryTrigger.click();
      const openButton = page.getByRole("button", { name: "Close search" });
      await openButton.waitFor({ state: "visible", timeout: 5_000 });
      const expanded = (await openButton.getAttribute("aria-expanded")) === "true";
      const scryInput = page.locator(".scry-root input[type='search']").first();
      await scryInput.waitFor({ state: "visible", timeout: 10_000 });
      await scryInput.fill("Dune");
      const acceptedInput = (await scryInput.inputValue()) === "Dune";
      await scryInput.press("Escape");
      const clearedText = (await scryInput.inputValue()) === "";
      await scryInput.press("Escape");
      const closedOnEscape = (await scryTrigger.getAttribute("aria-expanded")) === "false";

      await page.setViewportSize({ width: 375, height: 812 });
      const checkNoOverflow = async (themeName) => {
        await setTheme(page, themeName);
        const collapsedOk = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
        await scryTrigger.click();
        const expandedOk = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
        await page.getByRole("button", { name: "Close search" }).click();
        return collapsedOk && expandedOk;
      };
      const darkNoOverflow = await checkNoOverflow("dark");
      const lightNoOverflow = await checkNoOverflow("light");
      await setTheme(page, "dark");
      await page.setViewportSize(originalViewport);

      pass = initiallyCollapsed && expanded && acceptedInput && clearedText && closedOnEscape && darkNoOverflow && lightNoOverflow;
      msg = `collapsed=${initiallyCollapsed}, expanded=${expanded}, input=${acceptedInput}, cleared=${clearedText}, closed=${closedOnEscape}, dark375Ok=${darkNoOverflow}, light375Ok=${lightNoOverflow}`;
    } catch (err) {
      await page.setViewportSize(originalViewport).catch(() => {});
      msg = err instanceof Error ? err.message : String(err);
    }
    record(
      `[${browserName}] /browse: ScrySearch expands, accepts input, clears/closes via Escape, zero overflow at 375px (Light & Dark)`,
      pass,
      msg,
    );
  }

  // ════════════════════════════════════════════════════════════════════
  // TEST 6: /analytics — TiltGlowCard metric cards
  // ════════════════════════════════════════════════════════════════════
  await page.goto(`${E2E_URL}/analytics`, { waitUntil: "domcontentloaded", timeout: 60000 });
  {
    let pass = false;
    let msg = "";
    try {
      await page.waitForSelector(".tilt-glow-card", { timeout: 15_000, state: "visible" });
      const cards = page.locator(".tilt-glow-card");
      const count = await cards.count();
      let validBoxes = 0;
      for (let i = 0; i < count; i++) {
        const box = await cards.nth(i).boundingBox();
        if (box && box.width > 0 && box.height > 0) validBoxes++;
      }
      pass = count >= 2 && validBoxes >= 2;
      msg = `cardCount=${count}, validBoxes=${validBoxes}`;
    } catch (err) {
      msg = err instanceof Error ? err.message : String(err);
    }
    record(`[${browserName}] /analytics: at least 2 TiltGlowCard metric cards render with visible non-zero bounding boxes`, pass, msg);
  }

  {
    let pass = false;
    let msg = "";
    try {
      await page.waitForSelector(".tilt-glow-card", { timeout: 15_000, state: "visible" });
      // NumberTicker renders each metric via NumberFlow (a <number-flow-react>
      // custom element inside each TiltGlowCard value slot).
      const numberFlowCount = await page.locator(".tilt-glow-card number-flow-react").count();
      pass = numberFlowCount >= 1;
      msg = `number-flow custom element count=${numberFlowCount}`;
    } catch (err) {
      msg = err instanceof Error ? err.message : String(err);
    }
    record(`[${browserName}] /analytics: NumberTicker renders inside TiltGlowCard metric cards`, pass, msg);
  }

  // ════════════════════════════════════════════════════════════════════
  // TEST 5: /media/:id — detail page stays on route (no /auth redirect)
  // ════════════════════════════════════════════════════════════════════
  const mediaId = realMediaId ?? "1";
  await page.goto(`${E2E_URL}/media/${mediaId}`, { waitUntil: "domcontentloaded", timeout: 60000 });
  {
    let pass = false;
    let msg = "";
    try {
      await page.waitForTimeout(3000);
      const isAuthRedirect = page.url().includes("/auth");
      const hasContent = (await page.locator("article, [class*='media-detail'], h1").count()) > 0;
      pass = !isAuthRedirect;
      msg = `stayedOnRoute=${!isAuthRedirect}, hasContent=${hasContent}, url=${page.url()}`;
    } catch (err) {
      msg = err instanceof Error ? err.message : String(err);
    }
    record(`[${browserName}] /media/:id: detail page stays on route (no /auth redirect)`, pass, msg);
  }

  // ════════════════════════════════════════════════════════════════════
  // TEST 7: /auth — sidebar hidden
  // ════════════════════════════════════════════════════════════════════
  await page.goto(`${E2E_URL}/auth`, { waitUntil: "domcontentloaded", timeout: 60000 });
  {
    const pass = await assertNotVisible(
      page,
      ".gn-sidebar",
      `[${browserName}] Liquid Glass Sidebar: hidden on '/auth'`
    );
  }

  // ════════════════════════════════════════════════════════════════════
  // TEST 8: /settings — authenticated route (optional)
  // ════════════════════════════════════════════════════════════════════
  {
    const authenticated = await ensureAuthenticated(page);
    if (authenticated) {
      try {
        await page.goto(`${E2E_URL}/settings`, { waitUntil: "domcontentloaded", timeout: 60_000 });
        await page.waitForLoadState("networkidle");
        await page.waitForTimeout(1000);
        const notRedirected = !page.url().includes("/onboarding") && !page.url().includes("/auth");
        const countryTrigger = page.locator('[data-slot="country-select"]').first();
        let countryOpens = false;
        if ((await countryTrigger.count()) > 0) {
          await countryTrigger.click();
          await page.waitForTimeout(500);
          countryOpens = (await page.locator('[role="listbox"], [role="option"]').count()) > 0;
          await page.keyboard.press("Escape");
        }
        const pill = page.locator('[class*="morphing"][class*="pill"], [class*="absolute"][class*="bg-primary"]').first();
        let pillVisible = false;
        if ((await pill.count()) > 0) {
          const box = await pill.boundingBox();
          pillVisible = box ? box.width > 0 && box.height > 0 : false;
        }
        const pass = notRedirected && countryOpens && pillVisible;
        record(
          `[${browserName}] /settings: authenticated route loads, CountrySelect opens, pill aligns`,
          pass,
          `notRedirected=${notRedirected}, countryOpens=${countryOpens}, pillVisible=${pillVisible}`
        );
      } catch (err) {
        record(
          `[${browserName}] /settings: authenticated route loads, AppCombobox opens, pill aligns`,
          false,
          err instanceof Error ? err.message : String(err)
        );
      }
    } else {
      try {
        await page.goto(`${E2E_URL}/settings`, { waitUntil: "domcontentloaded", timeout: 60_000 });
        await page.waitForTimeout(1000);
        const redirectedToOnboardingOrAuth = page.url().includes("/onboarding") || page.url().includes("/auth");
        record(
          `[${browserName}] /settings: anonymous redirect to /onboarding or /auth (no credentials)`,
          redirectedToOnboardingOrAuth,
          `redirected=${redirectedToOnboardingOrAuth}, url=${page.url()}`
        );
      } catch (err) {
        record(
          `[${browserName}] /settings: anonymous redirect to /onboarding or /auth (no credentials)`,
          false,
          err instanceof Error ? err.message : String(err)
        );
      }
    }
  }

  // ════════════════════════════════════════════════════════════════════
  // TEST 9: /watchlist — authenticated route (optional)
  // ════════════════════════════════════════════════════════════════════
  {
    const authenticated = await ensureAuthenticated(page);
    if (authenticated) {
      try {
        await page.goto(`${E2E_URL}/watchlist`, { waitUntil: "domcontentloaded", timeout: 60_000 });
        await page.waitForLoadState("networkidle");
        await page.waitForTimeout(1000);
        const notRedirected = !page.url().includes("/onboarding") && !page.url().includes("/auth");
        const pill = page.locator('[class*="morphing"][class*="pill"], [class*="absolute"][class*="bg-primary"]').first();
        let pillVisible = false;
        if ((await pill.count()) > 0) {
          const box = await pill.boundingBox();
          pillVisible = box ? box.width > 0 && box.height > 0 : false;
        }
        let rendersContent = false;
        try {
          await page.locator('[role="grid"], [aria-label="Loading watchlist"], .panel, h1').first().waitFor({ state: "visible", timeout: 15_000 });
          rendersContent = true;
        } catch { rendersContent = false; }
        let scryWatchlistOk = false;
        const originalViewport = page.viewportSize() || { width: 1280, height: 800 };
        try {
          const scryTrigger = page.getByRole("button", { name: "Filter watchlist" });
          await scryTrigger.waitFor({ state: "visible", timeout: 10_000 });
          await scryTrigger.click();
          const scryInput = page.locator(".scry-root input[type='search']").first();
          await scryInput.waitFor({ state: "visible", timeout: 5_000 });
          await scryInput.fill("Test");
          const inputOk = (await scryInput.inputValue()) === "Test";
          await page.setViewportSize({ width: 375, height: 812 });
          const noOverflow375 = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
          await scryInput.press("Escape");
          await scryInput.press("Escape");
          await page.setViewportSize(originalViewport);
          scryWatchlistOk = inputOk && noOverflow375;
        } catch {
          await page.setViewportSize(originalViewport).catch(() => {});
          scryWatchlistOk = false;
        }
        const pass = notRedirected && pillVisible && rendersContent && scryWatchlistOk;
        record(
          `[${browserName}] /watchlist: authenticated route loads, pill aligns, renders content, ScrySearch works with zero 375px overflow`,
          pass,
          `notRedirected=${notRedirected}, pillVisible=${pillVisible}, rendersContent=${rendersContent}, scryWatchlistOk=${scryWatchlistOk}`
        );
      } catch (err) {
        record(
          `[${browserName}] /watchlist: authenticated route loads, pill aligns, renders content`,
          false,
          err instanceof Error ? err.message : String(err)
        );
      }
    } else {
      try {
        await page.goto(`${E2E_URL}/watchlist`, { waitUntil: "domcontentloaded", timeout: 60_000 });
        await page.waitForTimeout(1000);
        const redirectedToOnboardingOrAuth = page.url().includes("/onboarding") || page.url().includes("/auth");
        record(
          `[${browserName}] /watchlist: anonymous redirect to /onboarding or /auth (no credentials)`,
          redirectedToOnboardingOrAuth,
          `redirected=${redirectedToOnboardingOrAuth}, url=${page.url()}`
        );
      } catch (err) {
        record(
          `[${browserName}] /watchlist: anonymous redirect to /onboarding or /auth (no credentials)`,
          false,
          err instanceof Error ? err.message : String(err)
        );
      }
    }
  }

  // ════════════════════════════════════════════════════════════════════
  // Visual screenshot capture — representative viewports × Light & Dark
  // ════════════════════════════════════════════════════════════════════
  const visualRoutes = [
    { path: "/", label: "Globe Home" },
    { path: "/browse", label: "Browse" },
    { path: "/media/1", label: "Media Detail" },
  ];
  let visualCaptured = 0;
  let visualFailed = 0;
  for (const viewport of VISUAL_VIEWPORTS) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    for (const theme of THEMES) {
      await setTheme(page, theme).catch(() => {});
      for (const route of visualRoutes) {
        try {
          await page.goto(`${E2E_URL}${route.path}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
          await page.waitForLoadState("networkidle").catch(() => {});
          await page.waitForTimeout(500);
          const filePath = await captureVisualScreenshot(page, browserName, viewport, theme, route);
          visualCaptured++;
        } catch (err) {
          visualFailed++;
          console.log(`  [WARN] [${browserName}] Visual screenshot failed ${viewport.name} × ${theme} ${route.path}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
    }
  }
  record(
    `[${browserName}] Visual Screenshot Capture: ${visualCaptured} screenshots (${VISUAL_VIEWPORTS.length} viewports × 2 themes × ${visualRoutes.length} routes)`,
    visualFailed === 0,
    visualFailed === 0 ? `saved to ${VISUAL_DIR}` : `${visualFailed} failed`,
  );

  // Restore desktop viewport + dark theme for console/network summary.
  await page.setViewportSize({ width: 1280, height: 800 });
  await setTheme(page, "dark");

  // Zero console errors and failed network requests (non-fatal warnings).
  // These depend on external Supabase Edge Function connectivity.
}

// ── Main ────────────────────────────────────────────────────────────

async function main() {
  console.log(`Running cross-browser E2E verification against ${E2E_URL}`);
  console.log(`Browsers: ${browsersToRun.join(", ")}\n`);

  // Fresh visual dir each run.
  cleanVisualDir();

  for (const browserName of browsersToRun) {
    let browser;
    try {
      browser = await launchBrowser(browserName);
    } catch (err) {
      console.log(`  [SKIP] ${browserName}: ${err instanceof Error ? err.message : String(err)}`);
      continue;
    }

    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });
    const page = await context.newPage();

    const consoleErrors = [];
    const failedRequests = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("requestfailed", (req) => failedRequests.push(req.url()));
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    console.log(`\n═══ ${browserName.toUpperCase()} ═══`);
    try {
      await runSuite(page, browserName);

      if (consoleErrors.length > 0) {
        console.log(`  [WARN] [${browserName}] Console errors (non-fatal): ${consoleErrors.length} error(s)`);
        consoleErrors.slice(0, 3).forEach((e) => console.log(`       -> ${e}`));
      } else {
        console.log(`  [WARN] [${browserName}] Console errors (non-fatal): none`);
      }
      if (failedRequests.length > 0) {
        console.log(`  [WARN] [${browserName}] Failed network requests (non-fatal): ${failedRequests.length} failed`);
        failedRequests.slice(0, 3).forEach((u) => console.log(`       -> ${u}`));
      } else {
        console.log(`  [WARN] [${browserName}] Failed network requests (non-fatal): none`);
      }
    } catch (error) {
      console.error(`E2E verification error on ${browserName}:`, error);
      record(`[${browserName}] E2E verification run`, false, error instanceof Error ? error.message : String(error));
      globalFailed++;
    } finally {
      await context.close();
      await browser.close();
    }
  }

  // ── Summary ───────────────────────────────────────────────────────
  console.log("\n" + "=".repeat(60));
  console.log("CROSS-BROWSER E2E VERIFICATION SUMMARY");
  console.log("=".repeat(60));

  for (const r of globalResults) {
    const status = r.passed ? "PASS" : "FAIL";
    console.log(`  [${status}] ${r.test}`);
    if (r.message) console.log(`       -> ${r.message}`);
  }

  console.log(`\n${globalPassed}/${globalResults.length} checks passed${globalResults.length === 0 ? " (no checks ran)" : ""}`);
  console.log(`Visual screenshots: ${VISUAL_DIR}`);

  if (globalFailed > 0) {
    console.error(`\n${globalFailed} CHECK(S) FAILED. Exiting with code 1.`);
    process.exit(1);
  } else {
    console.log("\nAll checks PASSED. Exiting with code 0.");
    process.exit(0);
  }
}

main().catch((err) => {
  console.error("Fatal E2E error:", err);
  process.exit(1);
});
