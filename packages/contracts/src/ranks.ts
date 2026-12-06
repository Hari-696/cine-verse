export const RANKS = [1, 2, 3, 4, 5] as const;
export const DECAY_RANKS = [1, 2, 3, 4] as const;

export type Rank = (typeof RANKS)[number];
export type DecayRank = (typeof DECAY_RANKS)[number];

export const MIN_DECAY_DAYS = 1;
export const MAX_DECAY_DAYS = 365;

export const RANK_LABELS: Readonly<Record<Rank, string>> = Object.freeze({
  1: "Must-Watch Now",
  2: "Highly Anticipated",
  3: "Normal",
  4: "Low Priority",
  5: "Backlog / Maybe",
});

export const DEFAULT_DECAY_DAYS: Readonly<Record<DecayRank, number>> =
  Object.freeze({
    1: 14,
    2: 30,
    3: 60,
    4: 90,
  });

export interface RankDefinition {
  readonly rank: Rank;
  readonly label: string;
  readonly defaultDecayDays: number | null;
  readonly isBacklogFloor: boolean;
}

export const RANK_DEFINITIONS: readonly RankDefinition[] = Object.freeze(
  RANKS.map((rank) => ({
    rank,
    label: RANK_LABELS[rank],
    defaultDecayDays: isDecayRank(rank) ? DEFAULT_DECAY_DAYS[rank] : null,
    isBacklogFloor: rank === 5,
  })),
);

export function isRank(value: unknown): value is Rank {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 5
  );
}

export function isDecayRank(value: unknown): value is DecayRank {
  return isRank(value) && value !== 5;
}

export function isValidDecayDays(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= MIN_DECAY_DAYS &&
    value <= MAX_DECAY_DAYS
  );
}

export function defaultDecayDaysFor(rank: Rank): number | null {
  return isDecayRank(rank) ? DEFAULT_DECAY_DAYS[rank] : null;
}

/** Returns the rank after one automatic priority drop. Rank 5 is the floor. */
export function rankAfterPriorityDrop(rank: Rank): Rank {
  return rank === 5 ? 5 : ((rank + 1) as Rank);
}
