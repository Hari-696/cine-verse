import { serviceClient } from "./auth.ts";

const memory = new Map<string, { response: unknown; expiresAt: number }>();

async function digest(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export async function cacheKey(namespace: string, value: string): Promise<string> {
  return `${namespace}:${await digest(value)}`;
}

export async function readCache<T>(key: string): Promise<T | null> {
  const local = memory.get(key);
  if (local && local.expiresAt > Date.now()) return local.response as T;
  if (local) memory.delete(key);

  const { data, error } = await serviceClient()
    .from("api_cache")
    .select("response, expires_at")
    .eq("cache_key", key)
    .maybeSingle();
  if (error || !data || new Date(data.expires_at).getTime() <= Date.now()) return null;
  memory.set(key, {
    response: data.response,
    expiresAt: new Date(data.expires_at).getTime(),
  });
  return data.response as T;
}

export async function writeCache(
  key: string,
  response: unknown,
  ttlSeconds: number,
): Promise<void> {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttlSeconds * 1000);
  memory.set(key, { response, expiresAt: expiresAt.getTime() });
  const { error } = await serviceClient().from("api_cache").upsert({
    cache_key: key,
    response,
    fetched_at: now.toISOString(),
    expires_at: expiresAt.toISOString(),
  });
  if (error) console.warn("Cache write skipped", error.message);
}
