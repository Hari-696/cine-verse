import {
  base64UrlDecode,
  buildFcmMessage,
  createFcmJwt,
  createFcmJwtPayload,
  loadFcmServiceAccount,
} from "./fcm.ts";

function pemFromPkcs8(value: ArrayBuffer): string {
  const bytes = new Uint8Array(value);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  const base64 = btoa(binary);
  return `-----BEGIN PRIVATE KEY-----\n${base64}\n-----END PRIVATE KEY-----\n`;
}

Deno.test("FCM JWT payload and RS256 signature are built with WebCrypto", async () => {
  const pair = await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"],
  ) as CryptoKeyPair;
  const account = {
    clientEmail: "dispatcher@example.test",
    privateKey: pemFromPkcs8(await crypto.subtle.exportKey("pkcs8", pair.privateKey)),
    projectId: "cine-verse-test",
  };
  const now = 1_700_000_000;

  const expectedPayload = createFcmJwtPayload(account, now);
  if (expectedPayload.iss !== account.clientEmail || expectedPayload.exp !== now + 3600) {
    throw new Error("Unexpected FCM JWT payload");
  }

  const jwt = await createFcmJwt(account, now);
  const [encodedHeader, encodedPayload, encodedSignature] = jwt.split(".");
  if (!encodedHeader || !encodedPayload || !encodedSignature) {
    throw new Error("FCM JWT is missing a segment");
  }
  const header = JSON.parse(
    new TextDecoder().decode(base64UrlDecode(encodedHeader)),
  ) as { alg: string; typ: string };
  const payload = JSON.parse(
    new TextDecoder().decode(base64UrlDecode(encodedPayload)),
  ) as typeof expectedPayload;
  if (header.alg !== "RS256" || header.typ !== "JWT") {
    throw new Error("Unexpected FCM JWT header");
  }
  if (
    payload.iss !== account.clientEmail ||
    payload.aud !== "https://oauth2.googleapis.com/token"
  ) {
    throw new Error("Unexpected signed FCM JWT payload");
  }

  const verified = await crypto.subtle.verify(
    { name: "RSASSA-PKCS1-v1_5" },
    pair.publicKey,
    base64UrlDecode(encodedSignature),
    new TextEncoder().encode(`${encodedHeader}.${encodedPayload}`),
  );
  if (!verified) throw new Error("FCM JWT signature did not verify");
});

Deno.test("FCM message formatting converts all data values to strings", () => {
  const message = buildFcmMessage(
    "device-token",
    "Priority dropped",
    "Your title moved to Rank 3.",
    {
      mediaId: "media-123",
      previousRank: 2,
      newRank: 3,
      watched: false,
      metadata: { source: "tmdb" },
      ignored: null,
    },
  );

  if (message.message.token !== "device-token") {
    throw new Error("FCM device token was not preserved");
  }
  if (message.message.notification.title !== "Priority dropped") {
    throw new Error("FCM notification title was not preserved");
  }
  if (message.message.data.mediaId !== "media-123") {
    throw new Error("FCM data values were not stringified");
  }
  if (message.message.data.previousRank !== "2") {
    throw new Error("FCM numeric data was not stringified");
  }
  if (message.message.data.metadata !== '{"source":"tmdb"}') {
    throw new Error("FCM object data was not JSON stringified");
  }
  if ("ignored" in message.message.data) {
    throw new Error("FCM null data should be omitted");
  }
});

Deno.test("FCM service account configuration accepts JSON or split environment variables", () => {
  const jsonAccount = loadFcmServiceAccount((name) =>
    name === "FCM_SERVICE_ACCOUNT_JSON"
      ? JSON.stringify({
        project_id: "project-json",
        client_email: "json@example.test",
        private_key: "line-one\\nline-two",
      })
      : undefined
  );
  if (jsonAccount?.projectId !== "project-json") {
    throw new Error("FCM JSON service account was not loaded");
  }
  if (jsonAccount?.privateKey !== "line-one\nline-two") {
    throw new Error("FCM escaped private-key newlines were not normalized");
  }

  const splitAccount = loadFcmServiceAccount((name) => ({
    FCM_CLIENT_EMAIL: "split@example.test",
    FCM_PRIVATE_KEY: "split-private-key",
    FCM_PROJECT_ID: "project-split",
  }[name]));
  if (splitAccount?.projectId !== "project-split") {
    throw new Error("FCM split service account was not loaded");
  }

  if (loadFcmServiceAccount(() => undefined) !== null) {
    throw new Error("Missing FCM configuration should remain unconfigured");
  }
});
