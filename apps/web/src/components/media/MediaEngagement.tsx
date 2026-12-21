import type { PersonCreditDTO } from "@cine-verse/contracts";
import { RiStarFill } from "@remixicon/react";
import { useRef, useState, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";

import { useAuth } from "@/hooks/useAuth";
import { useWatchlistEntryMutation } from "@/hooks/useWatchlist";
import { cn } from "@/lib/utils";

/**
 * Interactive 1–5 star rating for a title, adapted from the comp-171 coss
 * star-rating demo. Stars map onto the persisted watchlist `userScore`
 * (0–10, one decimal place): stars → `userScore = stars * 2` (2, 4, 6, 8, 10).
 * Signed-in users persist through `useWatchlistEntryMutation` (optimistic
 * cache patch + rollback on error); guests (anonymous background sessions)
 * rate locally and see a "sign in to save" hint.
 */
export interface MediaStarRatingProps {
  /** Canonical media UUID (`detail.id`) the rating is persisted against. */
  mediaId: string;
  /** Media title, used for accessible labels. */
  title: string;
  /**
   * The watchlist item's persisted `userScore` (0–10) or `null` when the
   * title has no rating yet (or is not on the watchlist). The lead wires
   * this from `watchlistItem?.userScore`.
   */
  score: number | null;
}

const STAR_VALUES = [1, 2, 3, 4, 5] as const;

/**
 * Map the persisted 0–10 `userScore` onto the 1–5 star UI. The contract only
 * accepts scores with at most one decimal place, and star clicks always
 * persist whole even numbers (2, 4, 6, 8, 10), so rounding to the nearest
 * even value keeps clicks and persisted values in sync.
 */
function starsFromScore(score: number | null): number | null {
  if (score === null) return null;
  return Math.min(5, Math.max(1, Math.round(score / 2)));
}

export function MediaStarRating({ mediaId, title, score }: MediaStarRatingProps) {
  const { session, loading } = useAuth();
  const entryMutation = useWatchlistEntryMutation();

  // Anonymous background sessions (public routes auto-sign-in anonymously)
  // and not-yet-resolved sessions both behave as guests: ratings stay local.
  // `is_anonymous` is optional in the Supabase types, hence the === true.
  const isGuest = loading || session === null || session.user.is_anonymous === true;

  const persistedStars = starsFromScore(score);

  // Design choice: stars render from this local display state rather than the
  // `score` prop directly. Clicks update it immediately so rapid clicks feel
  // instant even when the title is not on the watchlist yet (the optimistic
  // cache patch in useWatchlistEntryMutation has no row to update in that
  // case). The react.dev "adjusting state when props change" pattern below
  // re-syncs from `persistedStars` whenever server truth moves — including
  // the hook's own cache rollback on error, which flips the prop back and
  // undoes the instant display for free.
  const [displayStars, setDisplayStars] = useState<number | null>(persistedStars);
  const [previousPersistedStars, setPreviousPersistedStars] = useState(persistedStars);
  if (persistedStars !== previousPersistedStars) {
    setPreviousPersistedStars(persistedStars);
    setDisplayStars(persistedStars);
  }

  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const starRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleSelect = (stars: number | null) => {
    setDisplayStars(stars);
    if (isGuest) return;
    // Stars → userScore is always a whole even number (2, 4, 6, 8, 10), which
    // upsert_watchlist_entry accepts (0–10, one decimal place). The hook's
    // onMutate optimistically patches the watchlist cache and rolls back on
    // error; the catch below only resets the instant display for the case
    // where no cache entry existed to roll back (title not on the watchlist
    // yet, so the RPC would create one).
    void entryMutation
      .mutateAsync({
        mediaId,
        entry: { userScore: stars === null ? null : stars * 2 },
      })
      .catch(() => {
        setDisplayStars((current) => (current === stars ? persistedStars : current));
      });
  };

  // W3C radiogroup keyboard pattern: arrows move focus (and selection, since
  // radios use automatic activation), Home/End jump to the ends, and
  // Enter/Space on the selected star fires a click, which clears the rating
  // (a radio group cannot natively un-select).
  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      nextIndex = (index + 1) % STAR_VALUES.length;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      nextIndex = (index + STAR_VALUES.length - 1) % STAR_VALUES.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = STAR_VALUES.length - 1;
    }
    if (nextIndex === null) return;
    event.preventDefault();
    const nextValue = STAR_VALUES[nextIndex];
    if (nextValue === undefined) return;
    starRefs.current[nextIndex]?.focus();
    handleSelect(nextValue);
  };

  // Roving tabindex: the selected star (or the first star when unrated) is
  // the single tab stop for the group.
  const tabStopValue: number = displayStars ?? 1;

  return (
    <div className="space-y-1.5">
      <fieldset className="m-0 min-w-0 border-0 p-0">
        <legend className="font-medium text-foreground text-sm leading-none">
          Rate this title
        </legend>
        <div
          aria-label={`Rate ${title} from 1 to 5 stars`}
          className="mt-2 inline-flex gap-0.5"
          onMouseLeave={() => setHoverRating(null)}
          role="radiogroup"
        >
          {STAR_VALUES.map((value, index) => {
            const effectiveRating = hoverRating ?? displayStars;
            const filled = effectiveRating !== null && value <= effectiveRating;
            const isSelected = displayStars !== null && value === displayStars;
            return (
              <button
                aria-checked={isSelected}
                className="group cursor-pointer rounded p-0.5 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                key={value}
                onClick={() => handleSelect(isSelected ? null : value)}
                onKeyDown={(event) => handleKeyDown(event, index)}
                onMouseEnter={() => setHoverRating(value)}
                ref={(element) => {
                  starRefs.current[index] = element;
                }}
                tabIndex={value === tabStopValue ? 0 : -1}
                type="button"
              >
                <RiStarFill
                  className={cn(
                    "transition-all group-hover:scale-110",
                    filled ? "text-amber-500" : "text-input",
                  )}
                  size={24}
                />
                <span className="sr-only">
                  {value} star{value === 1 ? "" : "s"}
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>

      {displayStars !== null && (
        <p className="text-muted-foreground text-xs">
          Your rating: {displayStars}/5 · click the star again to clear
        </p>
      )}

      {!loading && isGuest && (
        <p className="text-muted-foreground text-xs">
          <Link className="underline underline-offset-2 hover:text-foreground" to="/auth">
            Sign in to save your rating
          </Link>
        </p>
      )}
    </div>
  );
}

/**
 * Overlapping cast/crew avatar row, adapted from the comp-409 demo. Renders
 * the first `max` people as 40px rings (photo or initials fallback) plus a
 * `+N` overflow button whose tooltip lists the remaining names.
 */
export interface CastAvatarGroupProps {
  /** e.g. `[...item.directors, ...item.cast]` — the caller composes the list. */
  people: PersonCreditDTO[];
  /** Visible avatars before the overflow button. Defaults to 6. */
  max?: number;
}

/** First letters of up to two name words, e.g. "Timothée Chalamet" → "TC". */
function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter((part) => part.length > 0);
  const first = parts[0]?.charAt(0) ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1]?.charAt(0) ?? "" : "";
  const initials = `${first}${last}`.toUpperCase();
  return initials.length > 0 ? initials : "?";
}

export function CastAvatarGroup({ people, max = 6 }: CastAvatarGroupProps) {
  // Render nothing for an empty list — the caller decides whether to show a
  // "Cast not listed" state.
  if (people.length === 0) return null;

  const visiblePeople = people.slice(0, max);
  const overflowCount = people.length - visiblePeople.length;
  const overflowNames = people.slice(max).map((person) => person.name).join(", ");

  return (
    <div className="-space-x-3 flex">
      {visiblePeople.map((person, index) => (
        <span
          className="relative block h-10 w-10 shrink-0 rounded-full ring-2 ring-background transition hover:z-10 hover:scale-105"
          key={`${person.personId ?? person.name}-${index}`}
          title={
            person.characterOrJob
              ? `${person.name} — ${person.characterOrJob}`
              : person.name
          }
        >
          {person.profileUrl ? (
            <img
              alt=""
              className="h-full w-full rounded-full object-cover"
              loading="lazy"
              src={person.profileUrl}
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center rounded-full bg-muted font-bold text-muted-foreground text-xs">
              {initialsFromName(person.name)}
            </span>
          )}
        </span>
      ))}
      {overflowCount > 0 && (
        <button
          aria-label={`And ${overflowCount} more: ${overflowNames}`}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted font-medium text-muted-foreground text-xs ring-2 ring-background transition hover:text-foreground"
          title={`And ${overflowCount} more: ${overflowNames}`}
          type="button"
        >
          +{overflowCount}
        </button>
      )}
    </div>
  );
}