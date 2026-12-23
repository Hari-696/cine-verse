import { chromium } from 'playwright';
import path from 'path';
import { pathToFileURL } from 'url';
import fs from 'fs';

const ROOT = path.resolve('.');
const POSTERS = path.join(ROOT, 'posters');
const HTML = path.join(POSTERS, 'abhinayam-poster.html');

const SIZES = {
  portrait:  { width: 1080, height: 1920, out: 'abhinayam-poster-portrait.png' },
  landscape: { width: 1920, height: 1080, out: 'abhinayam-poster-landscape.png' },
};

// Razor-sharp 4K output: deviceScaleFactor: 2 doubles the CSS-pixel viewport,
// e.g. 1080x1920 -> 2160x3840, 1920x1080 -> 3840x2160.
const DEVICE_SCALE_FACTOR = 2;

(async () => {
  fs.mkdirSync(POSTERS, { recursive: true });

  const browser = await chromium.launch();
  const context = await browser.newContext({
    deviceScaleFactor: DEVICE_SCALE_FACTOR,
    // Force dark color scheme so the logo renders in its dark-mode colors
    // (off-white ink + cyan accent) regardless of the host OS setting.
    colorScheme: 'dark',
  });
  const page = await context.newPage();

  const fileUrl = pathToFileURL(HTML).href;

  for (const [ratio, spec] of Object.entries(SIZES)) {
    await page.setViewportSize({ width: spec.width, height: spec.height });

    await page.goto(`${fileUrl}?ratio=${ratio}`, {
      waitUntil: 'networkidle',
    });

    // Give the starfield script and embedded webfont a moment to paint.
    await page.waitForTimeout(700);

    const outPath = path.join(POSTERS, spec.out);
    await page.screenshot({
      path: outPath,
      fullPage: true,
    });

    const size = (await fs.promises.stat(outPath)).size;
    console.log(`Rendered ${ratio} (${spec.width}x${spec.height} @ ${DEVICE_SCALE_FACTOR}x) -> ${outPath} (${(size / 1024 / 1024).toFixed(2)} MB)`);
  }

  await browser.close();
  console.log('Done. Both posters are on disk.');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
