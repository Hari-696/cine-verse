export interface EdgeEnvironment {
  supabaseUrl: string;
  supabaseAnonKey: string;
  serviceRoleKey: string;
  tmdbToken: string;
  anilistUrl: string;
  appOrigins: string[];
}

function required(name: string): string {
  const value = Deno.env.get(name)?.trim();
  if (!value) throw new Error(`Missing Edge Function secret: ${name}`);
  return value;
}

let cached: EdgeEnvironment | undefined;

export function edgeEnv(): EdgeEnvironment {
  if (cached) return cached;
  const origins = (Deno.env.get("APP_ORIGIN") ?? "http://localhost:5173")
    .split(",")
    .map((origin) => origin.trim().replace(/\/$/, ""))
    .filter(Boolean);
  cached = {
    supabaseUrl: required("SUPABASE_URL").replace(/\/$/, ""),
    supabaseAnonKey: required("SUPABASE_ANON_KEY"),
    serviceRoleKey: required("SUPABASE_SERVICE_ROLE_KEY"),
    tmdbToken: required("TMDB_API_READ_ACCESS_TOKEN"),
    anilistUrl: Deno.env.get("ANILIST_API_URL") ?? "https://graphql.anilist.co",
    appOrigins: origins,
  };
  return cached;
}
