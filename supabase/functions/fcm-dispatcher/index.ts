import { serviceClient } from "../_shared/auth.ts";
import {
  buildFcmMessage,
  exchangeFcmAccessToken,
  loadFcmServiceAccount,
  sendFcmMessage,
} from "../_shared/fcm.ts";
import {
  errorResponse,
  HttpError,
  jsonResponse,
  preflight,
  requireMethod,
} from "../_shared/http.ts";

interface NotificationRow {
  id: number | string;
  user_id: string;
  title: string;
  body: string;
  data: Record<string, unknown> | null;
  attempts: number;
}

interface PushTokenRow {
  user_id: string;
  token: string;
}

interface PendingNotification {
  id: number;
  userId: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
  attempts: number;
}

function record(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null
    ? value as Record<string, unknown>
    : {};
}

function mapNotification(row: NotificationRow): PendingNotification {
  return {
    id: Number(row.id),
    userId: row.user_id,
    title: row.title,
    body: row.body,
    data: record(row.data),
    attempts: Number(row.attempts),
  };
}

function requireServiceRole(request: Request): void {
  const expected = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")?.trim();
  if (!expected) {
    throw new HttpError(
      500,
      "SERVICE_ROLE_KEY_MISSING",
      "SUPABASE_SERVICE_ROLE_KEY is not configured.",
    );
  }
  const provided = request.headers.get("authorization")
    ?.replace(/^Bearer\s+/i, "")
    .trim();
  if (!provided || provided !== expected) {
    throw new HttpError(
      401,
      "SERVICE_ROLE_REQUIRED",
      "Service-role authorization is required.",
    );
  }
}

async function claimNotification(
  notification: PendingNotification,
  lockedAt: string,
): Promise<boolean> {
  const { data, error } = await serviceClient()
    .from("notifications")
    .update({
      status: "processing",
      attempts: notification.attempts + 1,
      locked_at: lockedAt,
    })
    .eq("id", notification.id)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();
  if (error) throw error;
  return data !== null;
}

async function finishNotification(
  notificationId: number,
  status: "sent" | "failed",
  lastError: string | null,
): Promise<void> {
  const { error } = await serviceClient()
    .from("notifications")
    .update({
      status,
      sent_at: status === "sent" ? new Date().toISOString() : null,
      last_error: lastError,
      locked_at: null,
    })
    .eq("id", notificationId)
    .eq("status", "processing");
  if (error) throw error;
}

Deno.serve(async (request) => {
  const options = preflight(request);
  if (options) return options;

  try {
    requireMethod(request, "POST");
    const account = loadFcmServiceAccount();
    if (!account) {
      return jsonResponse(request, {
        ok: true,
        skipped: true,
        reason: "FCM_NOT_CONFIGURED",
        processed: 0,
        sent: 0,
        failed: 0,
      });
    }

    requireServiceRole(request);
    const client = serviceClient();
    const accessToken = await exchangeFcmAccessToken(account);
    const now = new Date();
    const lockedAt = now.toISOString();

    // Recover a claim left behind by a terminated dispatcher invocation.
    const staleBefore = new Date(now.getTime() - 15 * 60 * 1000).toISOString();
    const { error: reclaimError } = await client
      .from("notifications")
      .update({ status: "pending", locked_at: null })
      .eq("status", "processing")
      .lt("locked_at", staleBefore);
    if (reclaimError) throw reclaimError;

    const { data, error } = await client
      .from("notifications")
      .select("id, user_id, title, body, data, attempts")
      .eq("status", "pending")
      .lte("available_at", lockedAt)
      .order("id")
      .limit(100);
    if (error) throw error;

    const notifications = (data as unknown as NotificationRow[]).map(mapNotification);
    const userIds = [
      ...new Set(notifications.map((notification) => notification.userId)),
    ];
    const tokensByUser = new Map<string, string[]>();
    if (userIds.length > 0) {
      const { data: tokenRows, error: tokenError } = await client
        .from("push_tokens")
        .select("user_id, token")
        .in("user_id", userIds);
      if (tokenError) throw tokenError;
      for (const row of tokenRows as unknown as PushTokenRow[]) {
        const tokens = tokensByUser.get(row.user_id) ?? [];
        tokens.push(row.token);
        tokensByUser.set(row.user_id, tokens);
      }
    }

    let processed = 0;
    let sent = 0;
    let failed = 0;
    for (const notification of notifications) {
      const claimed = await claimNotification(notification, lockedAt);
      if (!claimed) continue;
      processed += 1;

      const tokens = tokensByUser.get(notification.userId) ?? [];
      if (tokens.length === 0) {
        await finishNotification(notification.id, "failed", "No registered push tokens.");
        failed += 1;
        continue;
      }

      const deliveries = await Promise.allSettled(
        tokens.map((token) =>
          sendFcmMessage(
            accessToken,
            account.projectId,
            buildFcmMessage(
              token,
              notification.title,
              notification.body,
              notification.data,
            ),
          )
        ),
      );
      const errors = deliveries
        .filter((result) => result.status === "rejected")
        .map((result) =>
          result.status === "rejected" ? String(result.reason) : "Unknown FCM error"
        );
      if (errors.length === 0) {
        await finishNotification(notification.id, "sent", null);
        sent += 1;
      } else {
        await finishNotification(
          notification.id,
          "failed",
          errors.join(" | ").slice(0, 1000),
        );
        failed += 1;
      }
    }

    return jsonResponse(request, {
      ok: true,
      skipped: false,
      processed,
      sent,
      failed,
    });
  } catch (error) {
    return errorResponse(request, error);
  }
});
