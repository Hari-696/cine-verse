const encoder = new TextEncoder();

export interface FcmServiceAccount {
  clientEmail: string;
  privateKey: string;
  projectId: string;
}

export interface FcmJwtPayload {
  iss: string;
  scope: string;
  aud: string;
  iat: number;
  exp: number;
}

export interface FcmMessage {
  message: {
    token: string;
    notification: {
      title: string;
      body: string;
    };
    data: Record<string, string>;
  };
}

export type EnvironmentReader = (name: string) => string | undefined;

function record(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null
    ? value as Record<string, unknown>
    : {};
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

export function normalizePrivateKey(value: string): string {
  return value.replace(/\\n/g, "\n").trim();
}

export function base64UrlEncode(value: Uint8Array | string): string {
  const bytes = typeof value === "string" ? encoder.encode(value) : value;
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

export function base64UrlDecode(value: string): Uint8Array<ArrayBuffer> {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

export function createFcmJwtPayload(
  account: FcmServiceAccount,
  nowSeconds = Math.floor(Date.now() / 1000),
): FcmJwtPayload {
  return {
    iss: account.clientEmail,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: nowSeconds,
    exp: nowSeconds + 3600,
  };
}

export function createFcmJwtHeader(): Record<string, string> {
  return { alg: "RS256", typ: "JWT" };
}

function pemToDer(privateKey: string): Uint8Array<ArrayBuffer> {
  const normalized = normalizePrivateKey(privateKey);
  const match = normalized.match(
    /-----BEGIN PRIVATE KEY-----([\s\S]+?)-----END PRIVATE KEY-----/,
  );
  if (!match?.[1]) {
    throw new Error("FCM private key must be a PKCS#8 PEM private key.");
  }
  const base64 = match[1].replace(/\s/g, "");
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

async function importSigningKey(privateKey: string): Promise<CryptoKey> {
  return await crypto.subtle.importKey(
    "pkcs8",
    pemToDer(privateKey),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
}

/** Create and sign an OAuth2 assertion using native Deno WebCrypto only. */
export async function createFcmJwt(
  account: FcmServiceAccount,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<string> {
  const header = base64UrlEncode(JSON.stringify(createFcmJwtHeader()));
  const payload = base64UrlEncode(
    JSON.stringify(createFcmJwtPayload(account, nowSeconds)),
  );
  const unsigned = `${header}.${payload}`;
  const key = await importSigningKey(account.privateKey);
  const signature = await crypto.subtle.sign(
    { name: "RSASSA-PKCS1-v1_5" },
    key,
    encoder.encode(unsigned),
  );
  return `${unsigned}.${base64UrlEncode(new Uint8Array(signature))}`;
}

export function formatFcmData(data: Record<string, unknown>): Record<string, string> {
  const formatted: Record<string, string> = {};
  for (const [key, value] of Object.entries(data)) {
    if (value === null || value === undefined) continue;
    if (typeof value === "object") {
      formatted[key] = JSON.stringify(value);
    } else {
      formatted[key] = String(value);
    }
  }
  return formatted;
}

export function buildFcmMessage(
  token: string,
  title: string,
  body: string,
  data: Record<string, unknown> = {},
): FcmMessage {
  return {
    message: {
      token,
      notification: { title, body },
      data: formatFcmData(data),
    },
  };
}

export function loadFcmServiceAccount(
  readEnvironment: EnvironmentReader = (name) => Deno.env.get(name),
): FcmServiceAccount | null {
  const serviceAccountJson = readEnvironment("FCM_SERVICE_ACCOUNT_JSON")?.trim();
  if (serviceAccountJson) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(serviceAccountJson);
    } catch {
      throw new Error("FCM_SERVICE_ACCOUNT_JSON must contain valid JSON.");
    }
    const account = record(parsed);
    const clientEmail = text(account.client_email);
    const privateKey = text(account.private_key);
    const projectId = text(account.project_id);
    if (!clientEmail || !privateKey || !projectId) {
      throw new Error(
        "FCM_SERVICE_ACCOUNT_JSON must include client_email, private_key, and project_id.",
      );
    }
    return {
      clientEmail,
      privateKey: normalizePrivateKey(privateKey),
      projectId,
    };
  }

  const clientEmail = readEnvironment("FCM_CLIENT_EMAIL")?.trim();
  const privateKey = readEnvironment("FCM_PRIVATE_KEY")?.trim();
  const projectId = readEnvironment("FCM_PROJECT_ID")?.trim();
  if (!clientEmail && !privateKey && !projectId) return null;
  if (!clientEmail || !privateKey || !projectId) {
    throw new Error(
      "FCM_CLIENT_EMAIL, FCM_PRIVATE_KEY, and FCM_PROJECT_ID must be configured together.",
    );
  }
  return {
    clientEmail,
    privateKey: normalizePrivateKey(privateKey),
    projectId,
  };
}

export async function exchangeFcmAccessToken(
  account: FcmServiceAccount,
): Promise<string> {
  const assertion = await createFcmJwt(account);
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const body = record(await response.json().catch(() => ({})));
  if (!response.ok) {
    throw new Error(`FCM OAuth token exchange failed with status ${response.status}.`);
  }
  const accessToken = text(body.access_token);
  if (!accessToken) {
    throw new Error("FCM OAuth token response did not include access_token.");
  }
  return accessToken;
}

export async function sendFcmMessage(
  accessToken: string,
  projectId: string,
  message: FcmMessage,
): Promise<void> {
  const response = await fetch(
    `https://fcm.googleapis.com/v1/projects/${
      encodeURIComponent(projectId)
    }/messages:send`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(message),
      signal: AbortSignal.timeout(10_000),
    },
  );
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 500);
    throw new Error(`FCM send failed with status ${response.status}: ${detail}`);
  }
}
