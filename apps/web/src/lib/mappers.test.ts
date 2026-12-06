import assert from "node:assert/strict";
import test from "node:test";
import { mapProfileRow } from "./mappers";

test("mapProfileRow maps Supabase snake_case columns before validation", () => {
  const completedAt = "2026-12-06T12:00:00.000Z";
  const profile = mapProfileRow({
    id: "e1a19f84-cf9d-4e59-a2b1-cdf41808a55d",
    display_name: null,
    country: "IN",
    onboarding_completed_at: completedAt,
    created_at: "2026-12-01T08:30:00.000Z",
    updated_at: completedAt,
  });

  assert.deepEqual(profile, {
    id: "e1a19f84-cf9d-4e59-a2b1-cdf41808a55d",
    displayName: null,
    country: "IN",
    onboardingCompletedAt: completedAt,
  });
});
