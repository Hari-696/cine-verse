import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const WEB_ENV_FILES = ["apps/web/.env", "apps/web/.env.local"];

/** Read VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY from env files and process
 * env (process env wins), mirroring how the web app is configured at runtime. */
function loadEnv() {
  const env = { ...process.env };
  for (const file of WEB_ENV_FILES) {
    const fullPath = path.resolve(REPO_ROOT, file);
    if (!fs.existsSync(fullPath)) continue;
    for (const rawLine of fs.readFileSync(fullPath, "utf8").split(/\r?\n/)) {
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
      if (!(key in process.env)) env[key] = value;
    }
  }
  return env;
}

class RequestError extends Error {
  constructor(status, code, message, body) {
    super(message);
    this.name = "RequestError";
    this.status = status;
    this.code = code;
    this.body = body;
  }
}

async function fetchJson(env, token, functionPath, params) {
  const base = String(env.VITE_SUPABASE_URL).replace(/\/$/, "");
  const url = new URL(`${base}/functions/v1/${functionPath}`);
  url.search = new URLSearchParams(params).toString();

  const response = await fetch(url.toString(), {
    headers: {
      Authorization: `Bearer ${token}`,
      apikey: String(env.VITE_SUPABASE_ANON_KEY),
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(30_000),
  });

  let body = null;
  try {
    body = await response.json();
  } catch {
    // Non-JSON error bodies are still errors.
  }
  if (!response.ok) {
    throw new RequestError(
      response.status,
      body && body.error ? body.error.code : null,
      body && body.error ? body.error.message : response.statusText,
      body,
    );
  }
  return body;
}

/** The Edge Functions verify the user JWT themselves (verify_jwt = false in
 * config.toml), so the caller must send a valid access token. Prefer an
 * explicit token; fall back to an anonymous Supabase Auth session so no extra
 * secrets are required when the project allows anonymous sign-ins. */
async function signInAnonymously(env) {
  const base = String(env.VITE_SUPABASE_URL).replace(/\/$/, "");
  const url = new URL(`${base}/auth/v1/signup`);
  const response = await fetch(url.toString(), {
    method: "POST",
    headers: {
      apikey: String(env.VITE_SUPABASE_ANON_KEY),
      Authorization: `Bearer ${env.VITE_SUPABASE_ANON_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({}),
    signal: AbortSignal.timeout(30_000),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body || !body.access_token) return null;
  return body.access_token;
}

async function resolveAccessToken(env) {
  if (env.VITE_SUPABASE_ACCESS_TOKEN) return env.VITE_SUPABASE_ACCESS_TOKEN;
  return await signInAnonymously(env);
}

const CATEGORIES = [
  { label: "Movie", query: "interstellar" },
  { label: "Series", query: "breaking bad" },
  { label: "Anime", query: "gintama" },
  { label: "Anime", query: "bleach" },
  { label: "Anime-Movie", query: "spirited away" },
];

async function checkCategory(
  env,
  token,
  { parseMediaSearchResponse, parseMediaDetail },
  category,
) {
  const startTime = Date.now();
  try {
    const search = await fetchJson(env, token, "media-search", {
      q: category.query,
      page: 1,
    });
    // Validate the search response shape against the shared contract.
    parseMediaSearchResponse(search);

    const items = search.items;
    if (!Array.isArray(items) || items.length === 0) {
      throw new Error("media-search returned no items");
    }

    const id = String(items[0].id);
    const encodedId = id;

    const detail = await fetchJson(env, token, "media-detail", {
      id: encodedId,
    });
    if (detail && detail.error && detail.error.code === "INVALID_MEDIA_ID") {
      throw new Error("media-detail returned INVALID_MEDIA_ID for search-emitted id");
    }
    // Validate the detail response shape against the shared contract.
    parseMediaDetail(detail);

    if (!detail.title || String(detail.title).trim().length === 0) {
      throw new Error("media-detail returned an empty title");
    }
    if (!detail.overview || String(detail.overview).trim().length === 0) {
      throw new Error("media-detail returned an empty synopsis");
    }

    return {
      ok: true,
      label: category.label,
      query: category.query,
      title: String(detail.title),
      id,
      ms: Date.now() - startTime,
    };
  } catch (error) {
    return {
      ok: false,
      label: category.label,
      query: category.query,
      error: error instanceof Error ? error.message : String(error),
      ms: Date.now() - startTime,
    };
  }
}

/** The media-globe endpoint must return the WebGL-capped dots array plus the
 * true uncapped totalCount of matching titles for the requested category. */
async function checkGlobe(env, token, { parseMediaGlobeResponse }) {
  const startTime = Date.now();
  try {
    const body = await fetchJson(env, token, "media-globe", {
      category: "all",
      limit: 300,
    });
    const parsed = parseMediaGlobeResponse(body);
    if (!Array.isArray(parsed.dots)) {
      throw new Error("media-globe returned no dots array");
    }
    if (
      typeof parsed.totalCount !== "number" ||
      !Number.isFinite(parsed.totalCount) ||
      parsed.totalCount < 0
    ) {
      throw new Error(
        `media-globe returned an invalid totalCount: ${String(parsed.totalCount)}`,
      );
    }
    if (parsed.totalCount < parsed.dots.length) {
      throw new Error(
        `media-globe totalCount (${parsed.totalCount}) is below dots.length (${parsed.dots.length})`,
      );
    }
    return {
      ok: true,
      label: "Globe",
      query: "media-globe",
      title: `${parsed.totalCount} titles (${parsed.dots.length} dots)`,
      id: "media-globe",
      ms: Date.now() - startTime,
    };
  } catch (error) {
    return {
      ok: false,
      label: "Globe",
      query: "media-globe",
      error: error instanceof Error ? error.message : String(error),
      ms: Date.now() - startTime,
    };
  }
}

function pad(value, width) {
  return String(value).padEnd(width, " ");
}

function printSummary(results) {
  console.log(
    "\nCine-Verse live smoke test: media-search -> media-detail -> media-globe",
  );
  console.log("=".repeat(70));
  console.log(` ${pad("status", 7)} | ${pad("category", 10)} | ${pad("query", 16)} | result`);
  console.log(`-${"-".repeat(7)}-|-${"-".repeat(10)}-|-${"-".repeat(16)}-|`);
  let failed = 0;
  for (const result of results) {
    const status = result.ok ? " PASS  " : " FAIL  ";
    const detail = result.ok
      ? `"${result.title}" (${result.id})`
      : result.error;
    console.log(
      ` ${status} | ${pad(result.label, 10)} | ${pad(result.query, 16)} | ${detail}`,
    );
    if (!result.ok) failed += 1;
  }
  console.log("-".repeat(70));
  console.log(
    `${results.length - failed}/${results.length} checks passed${
      results.length === 0 ? " (no checks ran)" : ""
    }`,
  );
  return failed;
}

async function main() {
  const env = loadEnv();

  if (!env.VITE_SUPABASE_URL) {
    console.error(
      "Missing VITE_SUPABASE_URL. Set it in apps/web/.env.local or the environment.",
    );
    process.exit(1);
  }
  if (!env.VITE_SUPABASE_ANON_KEY) {
    console.error(
      "Missing VITE_SUPABASE_ANON_KEY. Set it in apps/web/.env.local or the environment.",
    );
    process.exit(1);
  }

  const contractsDist = path.resolve(
    REPO_ROOT,
    "packages/contracts/dist/index.js",
  );
  if (!fs.existsSync(contractsDist)) {
    console.error(
      "Contract build not found. Run `pnpm --filter @cine-verse/contracts build` first.",
    );
    process.exit(1);
  }

  const {
    parseMediaSearchResponse,
    parseMediaDetail,
    parseMediaGlobeResponse,
  } = await import(pathToFileURL(contractsDist).href);

  let token;
  try {
    token = await resolveAccessToken(env);
  } catch (error) {
    console.error(
      "Could not obtain an access token for the Edge Functions: " +
        (error instanceof Error ? error.message : String(error)) +
        ". Set VITE_SUPABASE_ACCESS_TOKEN, or make sure the Supabase project " +
        "is reachable and allows anonymous sign-ins.",
    );
    process.exit(1);
  }
  if (!token) {
    console.error(
      "No access token available for the Edge Functions. Set " +
        "VITE_SUPABASE_ACCESS_TOKEN, or enable anonymous sign-ins for the " +
        "Supabase project.",
    );
    process.exit(1);
  }

  console.log(`Functions: ${env.VITE_SUPABASE_URL}/functions/v1`);

  const contracts = {
    parseMediaSearchResponse,
    parseMediaDetail,
    parseMediaGlobeResponse,
  };

  const results = [];
  for (const category of CATEGORIES) {
    results.push(await checkCategory(env, token, contracts, category));
  }
  results.push(await checkGlobe(env, token, contracts));

  const failed = printSummary(results);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((error) => {
  console.error("Smoke test failed unexpectedly:", error);
  process.exit(1);
});
