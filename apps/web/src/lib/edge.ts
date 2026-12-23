import { supabase } from "./supabase";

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

/** Resolve an access token for public discovery routes. Ensures an
 *  anonymous Supabase session exists so auth-requiring Edge Functions
 *  (e.g. media-detail) succeed without redirecting the user to /auth.
 *  Returns null when anonymous sign-in is unavailable; public Edge
 *  Functions that don't require auth will still respond. */
async function accessToken(): Promise<string | null> {
  const { data: sessionData } = await supabase.auth.getSession();
  if (sessionData.session?.access_token) {
    return sessionData.session.access_token;
  }
  const { data: anonData, error: anonError } =
    await supabase.auth.signInAnonymously();
  if (!anonError && anonData.session?.access_token) {
    return anonData.session.access_token;
  }
  return null;
}

export async function edgeGet<T>(
  path: string,
  parameters: Record<string, string | number | undefined>,
  signal?: AbortSignal,
): Promise<T> {
  const headers: Record<string, string> = {
    apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
    Accept: "application/json",
  };
  const token = await accessToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(parameters)) {
    if (value !== undefined) query.set(key, String(value));
  }

  const request = async (): Promise<Response> =>
    fetch(`${functionsUrl}/${path}?${query.toString()}`, {
      headers,
      signal: signal ?? null,
    });

  let response = await request();
  if (!response.ok && response.status === 401) {
    // Anonymous session may have been lost or blocked: refresh the token
    // and retry once so public discovery keeps working.
    const retried = await accessToken();
    if (retried) {
      headers.Authorization = `Bearer ${retried}`;
      response = await request();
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
