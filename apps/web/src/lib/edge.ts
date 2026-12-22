import { supabase } from "./supabase";

let attempted = false;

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

export async function edgeGet<T>(
  path: string,
  parameters: Record<string, string | number | undefined>,
  signal?: AbortSignal,
): Promise<T> {
  let { data: sessionData } = await supabase.auth.getSession();
  let accessToken = sessionData.session?.access_token;

  // Public discovery routes may not have a real session yet. Ensure an
  // anonymous session exists so Edge Function calls succeed without
  // redirecting the user to /auth. If anonymous sign-in is unavailable
  // (e.g. not enabled on the project), proceed without a token—public
  // Edge Functions that don't require auth will still respond.
  if (!accessToken && !attempted) {
    attempted = true;
    const { data: anonData, error: anonError } = await supabase.auth.signInAnonymously();
    if (!anonError && anonData.session) {
      accessToken = anonData.session.access_token;
      sessionData = { session: anonData.session } as { session: typeof anonData.session };
    }
  }

  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(parameters)) {
    if (value !== undefined) query.set(key, String(value));
  }
  const headers: Record<string, string> = {
    apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
    Accept: "application/json",
  };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }
  const response = await fetch(`${functionsUrl}/${path}?${query.toString()}`, {
    headers,
    signal: signal ?? null,
  });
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
