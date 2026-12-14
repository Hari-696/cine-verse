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

/** Theme-adaptive rank colors for badges, dots, and accents.
 *
 * Light mode: deep `-700`/`-800` text on soft `-100` fill with `-300` border.
 * Dark mode: bright `-300` text on translucent `-500/15` fill with `-500/30` border.
 * Dot color is the solid/high-contrast accent for the rank indicator circle.
 */
export interface RankColorStyle {
  badge: string;
  dot: string;
}

export const RANK_COLORS: Readonly<Record<Rank, RankColorStyle>> = Object.freeze({
  1: {
    badge: "bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30",
    dot: "bg-rose-600 dark:bg-rose-400",
  },
  2: {
    badge: "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30",
    dot: "bg-amber-600 dark:bg-amber-400",
  },
  3: {
    badge: "bg-indigo-100 text-indigo-800 border-indigo-300 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30",
    dot: "bg-indigo-600 dark:bg-indigo-400",
  },
  4: {
    badge: "bg-teal-100 text-teal-800 border-teal-300 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30",
    dot: "bg-teal-600 dark:bg-teal-400",
  },
  5: {
    badge: "bg-zinc-200 text-zinc-800 border-zinc-300 dark:bg-zinc-500/20 dark:text-zinc-300 dark:border-zinc-500/30",
    dot: "bg-zinc-600 dark:bg-zinc-400",
  },
});
