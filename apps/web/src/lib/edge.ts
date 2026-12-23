import { supabase } from "./supabase";

let signInAttempted = false;
let cachedToken: string | null = null;

const env = import.meta.env ?? {};
const functionsUrl = `${env.VITE_SUPABASE_URL ?? "http://localhost"}/functions/v1`;

export class EdgeRequestError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string,
  ) {
    super(message);
    this.name = "EdgeRequestError";
  }
}

/** Resolve a bearer token for Edge Function calls. Public discovery routes
 * use an anonymous Supabase session so auth-requiring Edge Functions
 * (e.g. media-detail) succeed without redirecting the user to /auth.
 * The token is cached for the page lifetime; on a 401 we clear it and
 * retry anonymous sign-in once so headless browsers that initially fail
 * to establish a session can still load title details. */
async function resolveToken(): Promise<string | null> {
  // Prefer an existing session token.
  const { data: sessionData } = await supabase.auth.getSession();
  if (sessionData.session?.access_token) {
    cachedToken = sessionData.session.access_token;
    return cachedToken;
  }
  // Reuse a previously obtained anonymous token.
  if (cachedToken) return cachedToken;
  // Attempt anonymous sign-in once per page lifetime.
  if (!signInAttempted) {
    signInAttempted = true;
    const { data: anonData, error } = await supabase.auth.signInAnonymously();
    if (!error && anonData.session?.access_token) {
      cachedToken = anonData.session.access_token;
      return cachedToken;
    }
  }
  return null;
}

export async function edgeGet<T>(
  path: string,
  parameters: Record<string, string | number | undefined>,
  signal?: AbortSignal,
): Promise<T> {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(parameters)) {
    if (value !== undefined) query.set(key, String(value));
  }
  const headers: Record<string, string> = {
    apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
    Accept: "application/json",
  };

  const request = async (token: string | null): Promise<Response> => {
    if (token) headers.Authorization = `Bearer ${token}`;
    else delete headers.Authorization;
    return fetch(`${functionsUrl}/${path}?${query.toString()}`, {
      headers,
      signal: signal ?? null,
    });
  };

  const token = await resolveToken();
  let response = await request(token);

  // On 401 the anonymous session may be stale or blocked: clear the cached
  // token, allow one more sign-in attempt, and retry the request.
  if (!response.ok && response.status === 401) {
    signInAttempted = false;
    cachedToken = null;
    const retried = await resolveToken();
    if (retried) {
      response = await request(retried);
    }
  }

  const body = await response.json().catch(() => null) as {
    error?: { code?: string; message?: string };
  } | null;
  if (!response.ok) {
    throw new EdgeRequestError(
      body?.error?.message ?? "The request could not be completed.",
      response.status,
      body?.error?.code ?? "EDGE_REQUEST_FAILED",
    );
  }
  return body as T;
}
