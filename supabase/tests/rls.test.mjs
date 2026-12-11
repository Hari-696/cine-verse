import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, beforeEach, test } from "node:test";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";

const root = fileURLToPath(new URL("../../", import.meta.url));
const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";
const MEDIA_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const MEDIA_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
let db;

async function asPostgres() {
  await db.exec("RESET ROLE; SELECT set_config('request.jwt.claim.sub', '', false);");
}

async function asUser(userId) {
  await asPostgres();
  await db.query("SELECT set_config('request.jwt.claim.sub', $1, false)", [userId]);
  await db.exec("SET ROLE authenticated");
}

async function insertMedia(mediaId, title = "Test title") {
  await db.query(
    "INSERT INTO public.media_items (id, kind, title, canonical_source) VALUES ($1, 'tv', $2, 'tmdb')",
    [mediaId, title],
  );
}

before(async () => {
  db = new PGlite();
  await db.waitReady;
  await db.exec(await readFile(new URL("./fixtures/auth_bootstrap.sql", import.meta.url), "utf8"));
  for (const name of [
    "00001_catalog_schema.sql",
    "00002_user_watchlist_schema.sql",
    "00003_rls_and_grants.sql",
    "00004_watchlist_rpcs.sql",
    "00005_priority_decay.sql",
    "00006_push_tokens.sql",
    "00007_streaming_provider_name_uniqueness.sql",
    "00008_episode_progress.sql",
    "00009_rich_watchlist_entries.sql",
  ]) {
    try {
      await db.exec(await readFile(`${root}supabase/migrations/${name}`, "utf8"));
    } catch (error) {
      throw new Error(`Failed applying ${name}: ${error.message}`, { cause: error });
    }
  }
});

beforeEach(async () => {
  await asPostgres();
  await db.exec("TRUNCATE auth.users CASCADE; TRUNCATE public.media_items CASCADE;");
  for (const [id, email, name] of [
    [USER_A, "a@example.test", "User A"],
    [USER_B, "b@example.test", "User B"],
  ]) {
    await db.query(
      "INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES ($1, $2, jsonb_build_object('display_name', $3::text))",
      [id, email, name],
    );
  }
  await insertMedia(MEDIA_A, "Shared series");
  await insertMedia(MEDIA_B, "Second series");
});

after(async () => {
  await db?.close();
});

test("auth bootstrap creates profiles and only Rank 1-4 defaults", async () => {
  const profiles = await db.query("SELECT id, display_name, country FROM public.profiles ORDER BY id");
  assert.equal(profiles.rows.length, 2);
  assert.equal(profiles.rows[0].display_name, "User A");
  assert.equal(profiles.rows[0].country, null);
  const settings = await db.query("SELECT rank, decay_days FROM public.user_rank_settings WHERE user_id = $1 ORDER BY rank", [USER_A]);
  assert.deepEqual(settings.rows.map((row) => [row.rank, row.decay_days]), [[1, 14], [2, 30], [3, 60], [4, 90]]);
  const rankFive = await db.query("SELECT count(*)::int AS count FROM public.user_rank_settings WHERE rank = 5");
  assert.equal(rankFive.rows[0].count, 0);
});

test("RLS isolates two users and direct watchlist mutations are denied", async () => {
  await asUser(USER_A);
  await db.query("SELECT * FROM public.add_to_watchlist($1::uuid, 1)", [MEDIA_A]);
  const ownA = await db.query("SELECT rank, user_id FROM public.watchlist_items");
  assert.equal(ownA.rows.length, 1);
  assert.equal(ownA.rows[0].user_id, USER_A);
  const hiddenB = await db.query("SELECT count(*)::int AS count FROM public.watchlist_items WHERE user_id = $1", [USER_B]);
  assert.equal(hiddenB.rows[0].count, 0);
  await assert.rejects(
    db.query("INSERT INTO public.watchlist_items (user_id, media_id, rank) VALUES ($1, $2, 3)", [USER_A, MEDIA_B]),
    /permission denied/,
  );
  await assert.rejects(db.query("UPDATE public.watchlist_items SET rank = 4"), /permission denied/);

  await asUser(USER_B);
  const isolated = await db.query("SELECT count(*)::int AS count FROM public.watchlist_items");
  assert.equal(isolated.rows[0].count, 0);
  await assert.rejects(
    db.query("SELECT * FROM public.set_watchlist_rank($1::uuid, 4)", [MEDIA_A]),
    /Watchlist item not found/,
  );
  await db.query("SELECT * FROM public.add_to_watchlist($1::uuid, 5)", [MEDIA_A]);
  const ownB = await db.query("SELECT rank, decay_days, decay_due_at FROM public.watchlist_items");
  assert.equal(ownB.rows.length, 1);
  assert.equal(ownB.rows[0].rank, 5);
  assert.equal(ownB.rows[0].decay_days, null);
  assert.equal(ownB.rows[0].decay_due_at, null);

  await asPostgres();
  const ranks = await db.query("SELECT user_id, rank FROM public.watchlist_items ORDER BY user_id");
  assert.deepEqual(ranks.rows.map((row) => [row.user_id, row.rank]), [[USER_A, 1], [USER_B, 5]]);
});

test("Rank 5 invariants and decay RPC validation hold inside PostgreSQL", async () => {
  await asUser(USER_A);
  await db.query("SELECT * FROM public.add_to_watchlist($1::uuid, 1)", [MEDIA_A]);
  const initial = await db.query("SELECT decay_days, decay_due_at > now() AS future FROM public.watchlist_items");
  assert.equal(initial.rows[0].decay_days, 14);
  assert.equal(initial.rows[0].future, true);
  await db.query("SELECT * FROM public.set_watchlist_rank($1::uuid, 5)", [MEDIA_A]);
  const floor = await db.query("SELECT rank, decay_days, decay_due_at FROM public.watchlist_items");
  assert.deepEqual(floor.rows[0], { rank: 5, decay_days: null, decay_due_at: null });
  await assert.rejects(db.query("SELECT * FROM public.set_rank_decay(5, 30)"), /Ranks 1-4/);
  await assert.rejects(db.query("SELECT * FROM public.set_rank_decay(1, 0)"), /between 1 and 365/);
  await assert.rejects(db.query("SELECT * FROM public.set_rank_decay(1, 366)"), /between 1 and 365/);
  await assert.rejects(db.query("SELECT * FROM public.add_to_watchlist($1::uuid, 6)", [MEDIA_B]), /Rank must be between/);

  await asPostgres();
  await assert.rejects(
    db.query("INSERT INTO public.watchlist_items (user_id, media_id, rank, decay_days) VALUES ($1, $2, 5, 14)", [USER_A, MEDIA_B]),
    /check constraint/,
  );
  await assert.rejects(
    db.query("INSERT INTO public.watchlist_items (user_id, media_id, rank, decay_days, decay_due_at) VALUES ($1, $2, 1, 14, NULL)", [USER_A, MEDIA_B]),
    /check constraint/,
  );
});

test("custom decay recalculates deadlines and watched/restore preserves invariants", async () => {
  await asUser(USER_A);
  await db.query("SELECT * FROM public.add_to_watchlist($1::uuid, 2)", [MEDIA_A]);
  await db.query("SELECT * FROM public.set_rank_decay(2, 45)");
  const changed = await db.query(`
    SELECT decay_days,
      abs(extract(epoch FROM (decay_due_at - (rank_entered_at + interval '45 days')))) < 1 AS recalculated
    FROM public.watchlist_items
  `);
  assert.equal(changed.rows[0].decay_days, 45);
  assert.equal(changed.rows[0].recalculated, true);

  await db.query("SELECT * FROM public.mark_watchlist_watched($1::uuid)", [MEDIA_A]);
  const watched = await db.query("SELECT status, decay_days, decay_due_at FROM public.watchlist_items");
  assert.equal(watched.rows[0].status, "watched");
  assert.equal(watched.rows[0].decay_days, 45);
  assert.equal(watched.rows[0].decay_due_at, null);

  await db.query("SELECT * FROM public.restore_watchlist_item($1::uuid)", [MEDIA_A]);
  const restored = await db.query("SELECT status, decay_days, decay_due_at > now() AS future FROM public.watchlist_items");
  assert.equal(restored.rows[0].status, "active");
  assert.equal(restored.rows[0].decay_days, 45);
  assert.equal(restored.rows[0].future, true);

  await db.query("SELECT * FROM public.set_watchlist_rank($1::uuid, 5)", [MEDIA_A]);
  await db.query("SELECT * FROM public.mark_watchlist_watched($1::uuid)", [MEDIA_A]);
  await db.query("SELECT * FROM public.restore_watchlist_item($1::uuid)", [MEDIA_A]);
  const floor = await db.query("SELECT status, rank, decay_days, decay_due_at FROM public.watchlist_items");
  assert.deepEqual(floor.rows[0], { status: "active", rank: 5, decay_days: null, decay_due_at: null });
});

test("episode progress is owner-scoped, validated, and auto-completes once", async () => {
  await asUser(USER_A);
  await db.query("SELECT * FROM public.add_to_watchlist($1::uuid, 1)", [MEDIA_A]);
  const item = await db.query("SELECT id::text AS id FROM public.watchlist_items");
  const itemId = item.rows[0].id;

  const updated = await db.query(
    "SELECT watched_episodes, total_episodes, status, decay_due_at FROM public.update_episode_progress($1::uuid, 2, 24)",
    [itemId],
  );
  assert.equal(updated.rows[0].watched_episodes, 2);
  assert.equal(updated.rows[0].total_episodes, 24);
  assert.equal(updated.rows[0].status, "active");
  assert.notEqual(updated.rows[0].decay_due_at, null);

  await asUser(USER_B);
  await assert.rejects(
    db.query(
      "SELECT * FROM public.update_episode_progress($1::uuid, 3, 24)",
      [itemId],
    ),
    /Watchlist item not found/,
  );

  await asUser(USER_A);
  await assert.rejects(
    db.query(
      "SELECT * FROM public.update_episode_progress($1::uuid, -1, 24)",
      [itemId],
    ),
    /zero or greater/,
  );
  await assert.rejects(
    db.query(
      "SELECT * FROM public.update_episode_progress($1::uuid, 1, -1)",
      [itemId],
    ),
    /zero or greater/,
  );

  const completed = await db.query(
    "SELECT watched_episodes, total_episodes, status, watched_at IS NOT NULL AS completed_at, decay_due_at FROM public.update_episode_progress($1::uuid, 24, 24)",
    [itemId],
  );
  assert.equal(completed.rows[0].watched_episodes, 24);
  assert.equal(completed.rows[0].status, "watched");
  assert.equal(completed.rows[0].completed_at, true);
  assert.equal(completed.rows[0].decay_due_at, null);

  const watchedAt = await db.query("SELECT watched_at FROM public.watchlist_items");
  await db.query(
    "SELECT * FROM public.update_episode_progress($1::uuid, 24, 24)",
    [itemId],
  );
  const repeated = await db.query("SELECT watched_at FROM public.watchlist_items");
  assert.deepEqual(repeated.rows[0].watched_at, watchedAt.rows[0].watched_at);
  const events = await db.query("SELECT count(*)::int AS count FROM public.watchlist_events WHERE event_type = 'watched'");
  assert.equal(events.rows[0].count, 1);
});

test("rich watchlist entries are caller-scoped and JSON patches preserve omitted values", async () => {
  await asUser(USER_A);
  const patch = {
    watch_status: "watching",
    is_favorite: true,
    user_score: 8.5,
    start_date: "2026-01-01",
    end_date: "2026-02-01",
    rewatches: 1,
    notes: "Continue next week.",
    season_progress: { "1": 8, "2": 3 },
  };
  await db.query(
    "SELECT * FROM public.upsert_watchlist_entry($1::uuid, $2::jsonb, $3::integer, $4::integer, $5::integer)",
    [MEDIA_A, JSON.stringify(patch), 2, 4, 24],
  );
  const created = await db.query(`
    SELECT status, watch_status, is_favorite, user_score::float8 AS user_score,
      to_char(start_date, 'YYYY-MM-DD') AS start_date,
      to_char(end_date, 'YYYY-MM-DD') AS end_date,
      rewatches, notes, season_progress, watched_episodes, total_episodes,
      decay_days, decay_due_at
    FROM public.watchlist_items
  `);
  assert.deepEqual(created.rows[0], {
    status: "active",
    watch_status: "watching",
    is_favorite: true,
    user_score: 8.5,
    start_date: "2026-01-01",
    end_date: "2026-02-01",
    rewatches: 1,
    notes: "Continue next week.",
    season_progress: { "1": 8, "2": 3 },
    watched_episodes: 4,
    total_episodes: 24,
    decay_days: 30,
    decay_due_at: created.rows[0].decay_due_at,
  });
  assert.notEqual(created.rows[0].decay_due_at, null);

  await asUser(USER_B);
  const hidden = await db.query("SELECT count(*)::int AS count FROM public.watchlist_items");
  assert.equal(hidden.rows[0].count, 0);
  await db.query(
    "SELECT * FROM public.upsert_watchlist_entry($1::uuid, $2::jsonb, $3::integer, $4::integer, $5::integer)",
    [MEDIA_A, JSON.stringify({ watch_status: "planning" }), 5, null, null],
  );
  const ownB = await db.query("SELECT rank, watch_status FROM public.watchlist_items");
  assert.deepEqual(ownB.rows, [{ rank: 5, watch_status: "planning" }]);

  await asUser(USER_A);
  await db.query(
    "SELECT * FROM public.upsert_watchlist_entry($1::uuid, $2::jsonb, $3::integer, $4::integer, $5::integer)",
    [MEDIA_A, JSON.stringify({ notes: "Updated only." }), null, null, null],
  );
  const preserved = await db.query(`
    SELECT watch_status, is_favorite, user_score::float8 AS user_score,
      to_char(start_date, 'YYYY-MM-DD') AS start_date,
      to_char(end_date, 'YYYY-MM-DD') AS end_date,
      rewatches, notes, season_progress, watched_episodes, total_episodes
    FROM public.watchlist_items
  `);
  assert.deepEqual(preserved.rows[0], {
    watch_status: "watching",
    is_favorite: true,
    user_score: 8.5,
    start_date: "2026-01-01",
    end_date: "2026-02-01",
    rewatches: 1,
    notes: "Updated only.",
    season_progress: { "1": 8, "2": 3 },
    watched_episodes: 4,
    total_episodes: 24,
  });
});

test("rich watchlist patches clear explicit nulls and validate lifecycle metadata", async () => {
  await asUser(USER_A);
  await db.query(
    "SELECT * FROM public.upsert_watchlist_entry($1::uuid, $2::jsonb, $3::integer, $4::integer, $5::integer)",
    [MEDIA_A, JSON.stringify({
      watch_status: "watching",
      user_score: 7.5,
      start_date: "2026-01-01",
      end_date: "2026-02-01",
      notes: "Temporary note",
      season_progress: { "1": 5 },
    }), 3, 5, 12],
  );
  await db.query(
    "SELECT * FROM public.upsert_watchlist_entry($1::uuid, $2::jsonb, $3::integer, $4::integer, $5::integer)",
    [MEDIA_A, JSON.stringify({
      user_score: null,
      start_date: null,
      end_date: null,
      notes: null,
      season_progress: {},
    }), null, null, null],
  );
  const cleared = await db.query(`
    SELECT user_score, start_date, end_date, notes, season_progress,
      watch_status, watched_episodes, total_episodes
    FROM public.watchlist_items
  `);
  assert.deepEqual(cleared.rows[0], {
    user_score: null,
    start_date: null,
    end_date: null,
    notes: null,
    season_progress: {},
    watch_status: "watching",
    watched_episodes: 5,
    total_episodes: 12,
  });

  const invalidPatches = [
    [{ watch_status: "invalid" }, /Watch status is invalid/],
    [{ watch_status: null }, /Watch status must be a string/],
    [{ is_favorite: null }, /Favorite must be a boolean/],
    [{ user_score: 8.55 }, /one decimal place/],
    [{ user_score: 11 }, /between 0 and 10/],
    [{ start_date: "01/01/2026" }, /YYYY-MM-DD/],
    [{ start_date: "2026-02-01", end_date: "2026-01-01" }, /End date cannot be before/],
    [{ rewatches: -1 }, /zero or greater/],
    [{ notes: 42 }, /Notes must be a string/],
    [{ season_progress: { season: 1 } }, /Season progress keys/],
    [{ season_progress: { "1": -1 } }, /zero or greater/],
    [{ season_progress: { "1": 1.5 } }, /whole numbers/],
  ];
  for (const [invalid, message] of invalidPatches) {
    await assert.rejects(
      db.query(
        "SELECT * FROM public.upsert_watchlist_entry($1::uuid, $2::jsonb, $3::integer, $4::integer, $5::integer)",
        [MEDIA_A, JSON.stringify(invalid), null, null, null],
      ),
      message,
    );
  }
});

test("rich completion synchronizes legacy status and preserves the first completion time", async () => {
  await asUser(USER_A);
  await db.query(
    "SELECT * FROM public.upsert_watchlist_entry($1::uuid, $2::jsonb, $3::integer, $4::integer, $5::integer)",
    [MEDIA_A, JSON.stringify({ watch_status: "watching" }), 1, 4, 24],
  );
  const completed = await db.query(`
    SELECT status, watch_status, watched_episodes, watched_at, decay_due_at
    FROM public.upsert_watchlist_entry(
      $1::uuid, $2::jsonb, $3::integer, $4::integer, $5::integer
    )
  `, [MEDIA_A, JSON.stringify({ watch_status: "completed" }), null, 24, 24]);
  assert.equal(completed.rows[0].status, "watched");
  assert.equal(completed.rows[0].watch_status, "completed");
  assert.equal(completed.rows[0].watched_episodes, 24);
  assert.notEqual(completed.rows[0].watched_at, null);
  assert.equal(completed.rows[0].decay_due_at, null);

  const firstWatchedAt = completed.rows[0].watched_at;
  await db.query(
    "SELECT * FROM public.upsert_watchlist_entry($1::uuid, $2::jsonb, $3::integer, $4::integer, $5::integer)",
    [MEDIA_A, JSON.stringify({ notes: "Still complete." }), null, null, null],
  );
  const repeated = await db.query("SELECT watched_at FROM public.watchlist_items");
  assert.deepEqual(repeated.rows[0].watched_at, firstWatchedAt);
  const events = await db.query(
    "SELECT count(*)::int AS count FROM public.watchlist_events WHERE event_type = 'watched'",
  );
  assert.equal(events.rows[0].count, 1);

  const restored = await db.query(`
    SELECT status, watch_status, watched_episodes, watched_at, decay_due_at > now() AS future
    FROM public.upsert_watchlist_entry(
      $1::uuid, $2::jsonb, $3::integer, $4::integer, $5::integer
    )
  `, [MEDIA_A, JSON.stringify({ watch_status: "watching" }), null, 4, 24]);
  assert.equal(restored.rows[0].status, "active");
  assert.equal(restored.rows[0].watch_status, "watching");
  assert.equal(restored.rows[0].watched_episodes, 4);
  assert.equal(restored.rows[0].watched_at, null);
  assert.equal(restored.rows[0].future, true);
});

test("rich watchlist upserts preserve the Rank 5 decay floor", async () => {
  await asUser(USER_A);
  const floor = await db.query(`
    SELECT rank, status, watch_status, decay_days, decay_due_at
    FROM public.upsert_watchlist_entry(
      $1::uuid, $2::jsonb, $3::integer, $4::integer, $5::integer
    )
  `, [MEDIA_A, JSON.stringify({ watch_status: "completed" }), 5, 10, 10]);
  assert.equal(floor.rows[0].rank, 5);
  assert.equal(floor.rows[0].status, "watched");
  assert.equal(floor.rows[0].watch_status, "completed");
  assert.equal(floor.rows[0].decay_days, null);
  assert.equal(floor.rows[0].decay_due_at, null);
});

test("legacy watchlist adds reset rich lifecycle state", async () => {
  await asUser(USER_A);
  await db.query(
    "SELECT * FROM public.upsert_watchlist_entry($1::uuid, $2::jsonb, $3::integer, $4::integer, $5::integer)",
    [MEDIA_A, JSON.stringify({ watch_status: "completed" }), 1, 12, 12],
  );
  await db.query("SELECT * FROM public.add_to_watchlist($1::uuid, 2)", [MEDIA_A]);
  const reset = await db.query(`
    SELECT status, watch_status, watched_episodes, watched_at, decay_days
    FROM public.watchlist_items
  `);
  assert.equal(reset.rows[0].status, "active");
  assert.equal(reset.rows[0].watch_status, "planning");
  assert.equal(reset.rows[0].watched_episodes, 0);
  assert.equal(reset.rows[0].watched_at, null);
  assert.equal(reset.rows[0].decay_days, 30);
});

test("dismissal and undo affect only the caller and never restore implicitly", async () => {
  await asUser(USER_A);
  await db.query("SELECT * FROM public.add_to_watchlist($1::uuid, 3)", [MEDIA_A]);
  await asUser(USER_B);
  await db.query("SELECT * FROM public.add_to_watchlist($1::uuid, 4)", [MEDIA_A]);
  await asUser(USER_A);
  await db.query("SELECT public.dismiss_media($1::uuid)", [MEDIA_A]);
  const own = await db.query("SELECT count(*)::int AS count FROM public.watchlist_items");
  const dismissed = await db.query("SELECT count(*)::int AS count FROM public.dismissed_media");
  assert.equal(own.rows[0].count, 0);
  assert.equal(dismissed.rows[0].count, 1);

  await asUser(USER_B);
  const other = await db.query("SELECT rank FROM public.watchlist_items");
  const hiddenDismissal = await db.query("SELECT count(*)::int AS count FROM public.dismissed_media");
  assert.equal(other.rows.length, 1);
  assert.equal(other.rows[0].rank, 4);
  assert.equal(hiddenDismissal.rows[0].count, 0);

  await asUser(USER_A);
  await db.query("SELECT public.undo_dismissal($1::uuid)", [MEDIA_A]);
  const afterUndo = await db.query("SELECT (SELECT count(*)::int FROM public.watchlist_items) AS items, (SELECT count(*)::int FROM public.dismissed_media) AS dismissals");
  assert.deepEqual(afterUndo.rows[0], { items: 0, dismissals: 0 });
});

test("priority decay demotes overdue active items and isolates notifications", async () => {
  await asUser(USER_A);
  await db.query("SELECT * FROM public.add_to_watchlist($1::uuid, 1)", [MEDIA_A]);
  await db.query("SELECT * FROM public.add_to_watchlist($1::uuid, 4)", [MEDIA_B]);
  await asUser(USER_B);
  await db.query("SELECT * FROM public.add_to_watchlist($1::uuid, 5)", [MEDIA_A]);
  await db.query("SELECT * FROM public.add_to_watchlist($1::uuid, 1)", [MEDIA_B]);
  await db.query("SELECT * FROM public.mark_watchlist_watched($1::uuid)", [MEDIA_B]);

  await asPostgres();
  await db.query(
    "UPDATE public.user_rank_settings SET decay_days = 45 WHERE user_id = $1 AND rank = 2",
    [USER_A],
  );
  await db.query(
    "UPDATE public.watchlist_items SET decay_due_at = now() - interval '1 hour' WHERE user_id = $1 AND status = 'active'",
    [USER_A],
  );
  const processed = await db.query("SELECT public.process_watchlist_decay() AS count");
  assert.equal(processed.rows[0].count, 2);

  const aItems = await db.query(
    "SELECT rank, decay_days, decay_due_at, status FROM public.watchlist_items WHERE user_id = $1 ORDER BY rank",
    [USER_A],
  );
  assert.equal(aItems.rows.length, 2);
  assert.equal(aItems.rows[0].rank, 2);
  assert.equal(aItems.rows[0].decay_days, 45);
  assert.equal(aItems.rows[0].decay_due_at > new Date(), true);
  assert.equal(aItems.rows[1].rank, 5);
  assert.equal(aItems.rows[1].decay_days, null);
  assert.equal(aItems.rows[1].decay_due_at, null);

  const bItems = await db.query(
    "SELECT rank, decay_days, decay_due_at, status FROM public.watchlist_items WHERE user_id = $1 ORDER BY rank",
    [USER_B],
  );
  assert.deepEqual(bItems.rows, [
    { rank: 1, decay_days: 14, decay_due_at: null, status: "watched" },
    { rank: 5, decay_days: null, decay_due_at: null, status: "active" },
  ]);

  await asUser(USER_A);
  const ownNotifications = await db.query(
    "SELECT previous_rank, new_rank, event_type, status FROM public.notifications ORDER BY previous_rank",
  );
  assert.deepEqual(ownNotifications.rows, [
    { previous_rank: 1, new_rank: 2, event_type: "priority_decay", status: "pending" },
    { previous_rank: 4, new_rank: 5, event_type: "priority_decay", status: "pending" },
  ]);
  await assert.rejects(
    db.query(
      "INSERT INTO public.notifications (user_id, media_id, previous_rank, new_rank, title, body) VALUES ($1, $2, 1, 2, 'x', 'y')",
      [USER_A, MEDIA_A],
    ),
    /permission denied/,
  );

  await asUser(USER_B);
  const hiddenNotifications = await db.query("SELECT count(*)::int AS count FROM public.notifications");
  assert.equal(hiddenNotifications.rows[0].count, 0);
});

test("push token registration is caller-scoped through protected RPCs", async () => {
  const token = "fcm-test-token-user-a";
  await asUser(USER_A);
  const registered = await db.query(
    "SELECT user_id, token, platform FROM public.register_push_token($1::text, 'web')",
    [token],
  );
  assert.deepEqual(registered.rows, [{ user_id: USER_A, token, platform: "web" }]);
  await assert.rejects(
    db.query(
      "INSERT INTO public.push_tokens (user_id, token) VALUES ($1, $2)",
      [USER_A, "direct-insert-token"],
    ),
    /permission denied/,
  );

  await asUser(USER_B);
  const hidden = await db.query("SELECT count(*)::int AS count FROM public.push_tokens");
  assert.equal(hidden.rows[0].count, 0);
  await db.query("SELECT public.unregister_push_token($1::text)", [token]);
  await asUser(USER_A);
  const stillRegistered = await db.query("SELECT count(*)::int AS count FROM public.push_tokens");
  assert.equal(stillRegistered.rows[0].count, 1);
  await db.query("SELECT public.unregister_push_token($1::text)", [token]);
  const removed = await db.query("SELECT count(*)::int AS count FROM public.push_tokens");
  assert.equal(removed.rows[0].count, 0);
});

test("distinct TMDB provider IDs can share the same streaming provider name", async () => {
  await asPostgres();
  await db.query(`
    INSERT INTO public.streaming_providers (tmdb_provider_id, name, display_priority)
    VALUES
      (9100, 'Amazon Prime Video', 10),
      (9101, 'Amazon Prime Video', 20)
  `);

  const providers = await db.query(`
    SELECT tmdb_provider_id, name
    FROM public.streaming_providers
    WHERE tmdb_provider_id IN (9100, 9101)
    ORDER BY tmdb_provider_id
  `);
  assert.deepEqual(providers.rows, [
    { tmdb_provider_id: 9100, name: "Amazon Prime Video" },
    { tmdb_provider_id: 9101, name: "Amazon Prime Video" },
  ]);

  await db.query(`
    INSERT INTO public.watch_provider_coverage (provider_id, country)
    VALUES (9100, 'IN'), (9101, 'IN')
  `);
  await db.query(`
    INSERT INTO public.media_watch_providers (media_id, provider_id, country, offer_type)
    VALUES ($1, 9100, 'IN', 'flatrate'), ($1, 9101, 'IN', 'flatrate')
  `, [MEDIA_A]);
  const availability = await db.query(`
    SELECT provider_id
    FROM public.media_watch_providers
    WHERE media_id = $1
    ORDER BY provider_id
  `, [MEDIA_A]);
  assert.deepEqual(availability.rows, [{ provider_id: 9100 }, { provider_id: 9101 }]);

  await asUser(USER_A);
  await db.query(
    "SELECT * FROM public.update_profile('User A', 'IN', ARRAY[9100, 9101]::integer[], true)",
  );
  const selectedProviders = await db.query(`
    SELECT provider_id
    FROM public.user_providers
    WHERE user_id = $1
    ORDER BY provider_id
  `, [USER_A]);
  assert.deepEqual(selectedProviders.rows, [{ provider_id: 9100 }, { provider_id: 9101 }]);

  await asPostgres();
  await db.query(`
    INSERT INTO public.streaming_providers (tmdb_provider_id, name, display_priority)
    VALUES (9100, 'Amazon Prime Video', 5)
    ON CONFLICT (tmdb_provider_id) DO UPDATE
    SET display_priority = EXCLUDED.display_priority
  `);
  const updated = await db.query(`
    SELECT display_priority
    FROM public.streaming_providers
    WHERE tmdb_provider_id = 9100
  `);
  assert.equal(updated.rows[0].display_priority, 5);

  await db.query("DELETE FROM public.streaming_providers WHERE tmdb_provider_id IN (9100, 9101)");
});

test("profile updates are caller-scoped and anonymous RPC calls are rejected", async () => {
  await asUser(USER_A);
  await db.query("SELECT * FROM public.update_profile('New name', 'IN', NULL, true)");
  const own = await db.query("SELECT display_name, country, onboarding_completed_at IS NOT NULL AS complete FROM public.profiles");
  assert.deepEqual(own.rows[0], { display_name: "New name", country: "IN", complete: true });
  await asUser(USER_B);
  const other = await db.query("SELECT count(*)::int AS count FROM public.profiles WHERE id = $1", [USER_A]);
  assert.equal(other.rows[0].count, 0);
  await asPostgres();
  const untouched = await db.query("SELECT display_name, country FROM public.profiles WHERE id = $1", [USER_B]);
  assert.deepEqual(untouched.rows[0], { display_name: "User B", country: null });

  await asPostgres();
  await db.exec("SET ROLE authenticated");
  const anonymousRows = await db.query("SELECT count(*)::int AS count FROM public.watchlist_items");
  assert.equal(anonymousRows.rows[0].count, 0);
  await assert.rejects(db.query("SELECT * FROM public.add_to_watchlist($1::uuid, 3)", [MEDIA_A]), /Authentication required/);
});
