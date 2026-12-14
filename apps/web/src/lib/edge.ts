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

export async function edgeGet<T>(
  path: string,
  parameters: Record<string, string | number | undefined>,
  signal?: AbortSignal,
): Promise<T> {
  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;
  if (!accessToken) throw new EdgeRequestError("Sign in to continue.", 401, "AUTH_REQUIRED");

  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(parameters)) {
    if (value !== undefined) query.set(key, String(value));
  }
  const response = await fetch(`${functionsUrl}/${path}?${query.toString()}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
      Accept: "application/json",
    },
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
