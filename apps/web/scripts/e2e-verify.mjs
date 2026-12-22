/** Hard automated Playwright E2E verification script.
 * Exits with code 1 if ANY assertion fails.
 * Usage: node apps/web/scripts/e2e-verify.mjs
 *      (or: E2E_URL=http://localhost:5173 node apps/web/scripts/e2e-verify.mjs)
 */

import { chromium } from "playwright";
import { performance } from "node:perf_hooks";

const E2E_URL = process.env.E2E_URL || "http://localhost:5173";
const TIMEOUT = 120_000;

async function main() {
  let passed = 0;
  let failed = 0;
  const results = [];

  console.log(`Running E2E verification against ${E2E_URL}\n`);

  const browser = await chromium.launch({
    headless: process.env.CI === "true",
    args: ["--disable-web-security", "--no-sandbox", "--disable-gpu"],
  });

  const context = await browser.newContext();
  const page = await context.newPage();

  try {
    // ============================================================
    // TEST 1: / (Globe Home)
    // ============================================================
    await page.goto(E2E_URL, { waitUntil: "networkidle", timeout: 60000 });

    // 1a. Body text MUST NOT contain "300 titles" or "LIVE"
    const bodyText = await page.innerText("body");
    const bodyTextTrimmed = bodyText.trim();

    let test1aPass = true;
    let test1aMsg = "";
    if (bodyTextTrimmed.includes("300 titles") || bodyTextTrimmed.includes("LIVE")) {
      test1aPass = false;
      test1aMsg = `Body text contains "300 titles" or "LIVE"`;
    }
    results.push({
      test: "Globe Home: body text must NOT contain '300 titles' or 'LIVE'",
      passed: test1aPass,
      message: test1aMsg,
    });
    if (test1aPass) passed++; else failed++;

    // 1b. Polaroid cards MUST have 0 overlapping bounding boxes
    let test1bPass = true;
    let test1bMsg = "";
    // Wait for globe polaroids to appear (edge function data fetch)
    await page.waitForSelector(".globe-polaroid", { timeout: 30000, state: "visible" });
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
            if (overlap) {
              overlapFound = true;
            }
          }
        }
      }
      if (overlapFound) {
        test1bPass = false;
        test1bMsg = `Found polaroid(s) with overlapping bounding boxes`;
      }
    }
    results.push({
      test: "Globe Home: polaroid cards have 0 overlapping bounding boxes",
      passed: test1bPass,
      message: test1bMsg || ` ${count} polaroid(s) checked, no overlaps found`,
    });
    if (test1bPass) passed++; else failed++;

    // 1c. Starfield <canvas> or Aurora backdrop element MUST exist in the DOM
    let test1cPass = false;
    let test1cMsg = "";
    await page.waitForSelector("#starfield, [class*='Aurora']", { timeout: 10000, state: "visible" });
    const starfieldCanvas = page.locator("#starfield");
    const canvasExists = (await starfieldCanvas.count()) > 0;
    const auroraElements = page.locator("[class*='Aurora']");
    const auroraExists = (await auroraElements.count()) > 0;

    if (canvasExists || auroraExists) {
      test1cPass = true;
      test1cMsg = `canvas=${canvasExists}, Aurora=${auroraExists}`;
    }
    results.push({
      test: "Globe Home: Starfield canvas or Aurora backdrop exists in DOM",
      passed: test1cPass,
      message: test1cMsg,
    });
    if (test1cPass) passed++; else failed++;

    // ============================================================
    // TEST 2: /onboarding
    // ============================================================
    await page.goto(`${E2E_URL}/onboarding`, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(2000);

    let test2Pass = false;
    let test2Msg = "";
    const onboardingBodyLen = await page.evaluate(() => document.body.innerText.trim().length);
    if (onboardingBodyLen > 20) {
      test2Pass = true;
      test2Msg = `body innerText length = ${onboardingBodyLen}`;
    } else {
      test2Msg = `body innerText length = ${onboardingBodyLen} (too short)`;
    }
    results.push({
      test: "/onboarding: document.body.innerText.trim().length > 20",
      passed: test2Pass,
      message: test2Msg,
    });
    if (test2Pass) passed++; else failed++;

    // ============================================================
    // TEST 3: /browse (Real Trending & Anime)
    // ============================================================
    await page.goto(`${E2E_URL}/browse`, { waitUntil: "domcontentloaded", timeout: 60000 });

    // 3a. browse-feed network call returns HTTP 200
    const browseFeedResponse = await page.waitForResponse(resp => resp.url().includes("browse-feed") && resp.status() === 200);
    const test3aPass = !!browseFeedResponse;
    const test3aMsg = test3aPass
      ? "browse-feed request found with HTTP 200"
      : "No browse-feed network request found with HTTP 200";
    results.push({
      test: "/browse: browse-feed network call returns HTTP 200",
      passed: test3aPass,
      message: test3aMsg,
    });
    if (test3aPass) passed++; else failed++;

    // 3b. Page MUST NOT show "5 -Our Time as ARASHI-" or "6.666 Scars" in Trending Now
    const browseBodyText = await page.innerText("body");
    const browseBodyTextTrimmed = browseBodyText.trim();
    let test3bPass = true;
    let test3bMsg = "";
    const badPhrases = ["5 -Our Time as ARASHI-", "6.666 Scars"];
    const foundBadPhrases = badPhrases.filter((phrase) => browseBodyTextTrimmed.includes(phrase));

    if (foundBadPhrases.length > 0) {
      test3bPass = false;
      test3bMsg = `Found banned phrases: ${foundBadPhrases.join(", ")}`;
    }
    results.push({
      test: "/browse: Trending Now does NOT contain '5 -Our Time as ARASHI-' or '6.666 Scars'",
      passed: test3bPass,
      message: test3bMsg,
    });
    if (test3bPass) passed++; else failed++;

    // 3c. Top Anime section MUST render at least 5 visible title cards
    let test3cPass = false;
    let test3cMsg = "";
    await page.waitForSelector(".anime-card, .poster-card", { timeout: 10000, state: "visible" });
    const animeCards = page.locator(".anime-card, .poster-card");
    const visibleAnimeCount = await animeCards.count();

    if (visibleAnimeCount >= 5) {
      test3cPass = true;
      test3cMsg = `visible anime cards: ${visibleAnimeCount}`;
    } else {
      test3cMsg = `visible anime cards: ${visibleAnimeCount} (need >= 5)`;
    }
    results.push({
      test: "/browse: Top Anime section renders at least 5 visible title cards",
      passed: test3cPass,
      message: test3cMsg,
    });
    if (test3cPass) passed++; else failed++;

    // 3d. Hero section MUST have a readable dark gradient scrim and visible title text
    let test3dPass = false;
    let test3dMsg = "";
    await page.waitForSelector("h1, h2", { timeout: 10000, state: "visible" });
    const heroTitle = await page.locator("h2, h1").first().textContent();
    const heroTitleTrimmed = (heroTitle || "").trim();
    const scrims = page.locator(".bg-gradient-to-br, .gradient, [class*='scrim']");
    const scrimCount = await scrims.count();
    const hasVisibleTitle = heroTitleTrimmed.length > 0 && heroTitleTrimmed.length < 100;

    if (scrimCount > 0 && hasVisibleTitle) {
      test3dPass = true;
      test3dMsg = `scrims=${scrimCount}, title="${heroTitleTrimmed}"`;
    } else {
      test3dMsg = `scrims=${scrimCount}, visibleTitle=${hasVisibleTitle}, title="${heroTitleTrimmed}"`;
    }
    results.push({
      test: "/browse: Hero section has readable dark gradient scrim and visible title text",
      passed: test3dPass,
      message: test3dMsg,
    });
    if (test3dPass) passed++; else failed++;

    // ============================================================
    // TEST 4: /browse (Clickable Streaming Platform Hub)
    // ============================================================
    await page.goto(`${E2E_URL}/browse`, { waitUntil: "domcontentloaded", timeout: 60000 });

    // Wait for platform pills to be visible
    await page.waitForSelector(`text=Prime Video`, { timeout: 10000, state: "visible" });

    let test4Pass = false;
    let test4Msg = "";

    await page.waitForSelector(`text=Prime Video`, { timeout: 10000, state: "visible" });
    const primeVideoBtn = page.locator(`text=Prime Video`).first();

    const primeVideoExists = (await primeVideoBtn.count()) > 0;

    if (primeVideoExists) {
      const urlBefore = page.url();

      await primeVideoBtn.click();

      await page.waitForTimeout(1500);

      const currentUrl = page.url();
      const urlHasPlatform = currentUrl.includes("?platform=");

      const newBodyText = await page.innerText("body");
      const titlesChanged = !newBodyText.includes("5 -Our Time as ARASHI-");

      if (urlHasPlatform && titlesChanged) {
        test4Pass = true;
        test4Msg = `URL has ?platform=, titles changed after click`;
      } else {
        test4Msg = `URL has ?platform=${urlHasPlatform}, titlesChanged=${titlesChanged}, currentUrl=${currentUrl}`;
      }
    } else {
      test4Msg = "Prime Video pill not found in the DOM";
    }

    results.push({
      test: "/browse: Clicking Prime Video updates URL with ?platform= and changes rendered titles",
      passed: test4Pass,
      message: test4Msg,
    });
    if (test4Pass) passed++; else failed++;

  } catch (error) {
    console.error("E2E verification error:", error);
    results.push({
      test: "E2E verification run",
      passed: false,
      message: error instanceof Error ? error.message : String(error),
    });
    failed++;
  } finally {
    await browser.close();
  }

  // ============================================================
  // Print summary and exit
  // ============================================================
  console.log("\n" + "=".repeat(60));
  console.log("E2E VERIFICATION SUMMARY");
  console.log("=".repeat(60));

  for (const r of results) {
    const status = r.passed ? "PASS" : "FAIL";
    console.log(`  [${status}] ${r.test}`);
    if (r.message) {
      console.log(`       -> ${r.message}`);
    }
  }

  console.log(
    `\n${passed}/${results.length} checks passed${results.length === 0 ? " (no checks ran)" : ""}`
  );

  if (failed > 0) {
    console.error(`\n${failed} CHECK(S) FAILED. Exiting with code 1.`);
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