import { HttpError } from "./http.ts";

export type MediaRefSource = "tmdb" | "anilist";
export type MediaRefKind = "movie" | "tv" | "anime";

export interface MediaRefExternalIdentity {
  source: MediaRefSource;
  externalId: string;
  mediaKind: MediaRefKind;
}

export type MediaRef =
  | { type: "canonical"; id: string }
  | { type: "external"; identity: MediaRefExternalIdentity };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TMDB_REF = /^tmdb:(movie|tv):(\d+)$/i;
const ANILIST_REF = /^anilist:(?:anime:)?(\d+)$/i;

/**
 * Parse a media reference into a canonical structure.
 *
 * Accepted forms:
 *   - canonical media UUID
 *   - `tmdb:movie:<numericId>` / `tmdb:tv:<numericId>`
 *   - `anilist:<numericId>` (canonical) and `anilist:anime:<numericId>` (alias)
 *
 * `anilist:anime:<numericId>` is accepted as an alias so URLs and links that
 * predate the canonical `anilist:<numericId>` form never break.
 */
export function parseMediaRef(value: string): MediaRef {
  if (UUID.test(value)) return { type: "canonical", id: value };

  const tmdb = TMDB_REF.exec(value);
  if (tmdb) {
    return {
      type: "external",
      identity: {
        source: "tmdb",
        externalId: tmdb[2]!,
        mediaKind: tmdb[1]! as MediaRefKind,
      },
    };
  }

  const anilist = ANILIST_REF.exec(value);
  if (anilist) {
    return {
      type: "external",
      identity: {
        source: "anilist",
        externalId: anilist[1]!,
        mediaKind: "anime",
      },
    };
  }

  throw new HttpError(
    400,
    "INVALID_MEDIA_ID",
    "A canonical media UUID or upstream media reference is required " +
      "(tmdb:movie:<id>, tmdb:tv:<id>, or anilist:<id>).",
  );
}

/**
 * Render a media reference as the stable string emitted in search responses
 * and accepted by media-detail. AniList is always the canonical
 * `anilist:<numericId>`; the `anilist:anime:<numericId>` alias remains
 * accepted by parseMediaRef but is never produced here.
 */
export function formatMediaRef(ref: MediaRef): string {
  if (ref.type === "canonical") return ref.id;
  const { source, mediaKind, externalId } = ref.identity;
  if (source === "tmdb") return `tmdb:${mediaKind}:${externalId}`;
  return `anilist:${externalId}`;
}
