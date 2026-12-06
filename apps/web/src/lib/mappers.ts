import { parseProfile, type ProfileDTO } from "@cine-verse/contracts";

export interface ProfileRow {
  id: string;
  display_name: string | null;
  country: string | null;
  onboarding_completed_at: string | null;
  created_at: string;
  updated_at: string;
}

/** Map PostgREST's snake_case profile row before DTO runtime validation. */
export function mapProfileRow(row: ProfileRow): ProfileDTO {
  return parseProfile({
    id: row.id,
    displayName: row.display_name,
    country: row.country,
    onboardingCompletedAt: row.onboarding_completed_at,
  });
}
