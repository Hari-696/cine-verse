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

export function mediaKindLabel(kind: "movie" | "tv" | "anime"): string {
  if (kind === "movie") return "Movie";
  if (kind === "anime") return "Anime";
  return "Series";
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
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}
