import { DEFAULT_TMDB_API_BASE_URL, tmdbApiBaseUrl } from "./tmdb.ts";

function assertEquals(actual: string, expected: string): void {
  if (actual !== expected) {
    throw new Error(`Expected ${expected}, received ${actual}`);
  }
}

Deno.test("TMDB base URL defaults directly and accepts a normalized local override", () => {
  const previous = Deno.env.get("TMDB_API_BASE_URL");
  try {
    Deno.env.delete("TMDB_API_BASE_URL");
    assertEquals(tmdbApiBaseUrl(), "https://api.themoviedb.org/3");
    assertEquals(tmdbApiBaseUrl(), DEFAULT_TMDB_API_BASE_URL);

    Deno.env.set("TMDB_API_BASE_URL", "  http://localhost:8080/tmdb/3///  ");
    assertEquals(tmdbApiBaseUrl(), "http://localhost:8080/tmdb/3");

    Deno.env.set("TMDB_API_BASE_URL", "   ");
    assertEquals(tmdbApiBaseUrl(), DEFAULT_TMDB_API_BASE_URL);
  } finally {
    if (previous === undefined) Deno.env.delete("TMDB_API_BASE_URL");
    else Deno.env.set("TMDB_API_BASE_URL", previous);
  }
});
