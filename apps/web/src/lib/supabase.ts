import { createClient } from "@supabase/supabase-js";

const env = import.meta.env ?? {};
const supabaseUrl = env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = env.VITE_SUPABASE_ANON_KEY as string | undefined;

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn(
    "Missing Supabase browser configuration. Copy .env.example and set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.",
  );
}

// Only the public anon/publishable key belongs here. Service-role and TMDB keys
// are exclusively Edge Function secrets.
export const supabase = createClient(supabaseUrl ?? "http://localhost", supabaseAnonKey ?? "test-anon-key", {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
