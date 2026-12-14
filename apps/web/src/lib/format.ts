export function formatDate(value: string | null, includeYear = true): string {
  if (!value) return "Date unknown";
  const date = new Date(value.length === 10 ? `${value}T00:00:00Z` : value);
  if (Number.isNaN(date.getTime())) return "Date unknown";
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    ...(includeYear ? { year: "numeric" } : {}),
    ...(value.length === 10 ? { timeZone: "UTC" } : {}),
  }).format(date);
}

export function formatMediaTypeLabel(
  kind: "movie" | "tv" | "anime",
  isAnimeMovie: boolean,
): string {
  if (kind === "anime" && isAnimeMovie) return "Anime-Movie";
  if (kind === "anime") return "Anime";
  if (kind === "movie") return "Movie";
  return "Series";
}

export function formatRuntime(minutes: number | null): string | null {
  if (minutes === null || minutes <= 0) return null;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  if (hours === 0) return `${remainder}m`;
  if (remainder === 0) return `${hours}h`;
  return `${hours}h ${remainder}m`;
}

export function initials(title: string): string {
  return title
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase())
    .join("");
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "object" && error !== null) {
    const candidate = error as {
      message?: unknown;
      details?: unknown;
      error?: { message?: unknown };
    };
    if (typeof candidate.message === "string" && candidate.message) {
      return candidate.message;
    }
    if (typeof candidate.details === "string" && candidate.details) {
      return candidate.details;
    }
    if (
      typeof candidate.error?.message === "string" &&
      candidate.error.message
    ) {
      return candidate.error.message;
    }
  }
  return "Something went wrong. Please try again.";
}
