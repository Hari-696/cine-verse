/**
 * Date formatting helper for the Dice UI data-table components.
 *
 * Kept separate from `@/lib/format` on purpose: the app's `formatDate`
 * takes `(value: string | null, includeYear?: boolean)` and is used by the
 * watchlist/title UI, while the data-table registry components call
 * `formatDate(date, intlOptions)`. Two signatures, two modules.
 */
export function formatDate(
  date: Date | string | number | undefined,
  opts: Intl.DateTimeFormatOptions = {},
) {
  if (!date) return "";

  try {
    return new Intl.DateTimeFormat("en-US", {
      month: opts.month ?? "long",
      day: opts.day ?? "numeric",
      year: opts.year ?? "numeric",
      ...opts,
    }).format(new Date(date));
  } catch {
    return "";
  }
}