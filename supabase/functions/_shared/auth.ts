import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.81.1";
import { edgeEnv } from "./env.ts";
import { HttpError } from "./http.ts";

export interface AuthenticatedContext {
  userId: string;
  client: SupabaseClient;
}

export async function requireUser(request: Request): Promise<AuthenticatedContext> {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) {
    throw new HttpError(401, "AUTH_REQUIRED", "Sign in to continue.");
  }
  const env = edgeEnv();
  const client = createClient(env.supabaseUrl, env.supabaseAnonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) {
    throw new HttpError(401, "INVALID_SESSION", "Your session is invalid or expired.");
  }
  return { userId: data.user.id, client };
}

let service: SupabaseClient | undefined;

export function serviceClient(): SupabaseClient {
  if (service) return service;
  const env = edgeEnv();
  service = createClient(env.supabaseUrl, env.serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return service;
}
