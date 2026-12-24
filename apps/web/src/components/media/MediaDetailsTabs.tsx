import { useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  type MediaDetailDTO,
  type MediaRecommendationDTO,
  type MediaSeasonDTO,
  type PersonCreditDTO,
  type WatchlistItemDTO,
} from "@cine-verse/contracts";
import { PlusIcon } from "lucide-react";
import { Accordion as AccordionPrimitive } from "radix-ui";

import { Poster } from "@/components/Poster";
import { WatchlistPosterAction } from "@/components/WatchlistPosterAction";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
} from "@/components/ui/accordion";
import { AnimatedBackground } from "@/components/ui/animated-background";
import {
  formatDate,
  formatMediaTypeLabel,
  formatRuntime,
} from "@/lib/format";

type DetailItem = MediaDetailDTO & { warnings: string[] };

type DetailTab = "overview" | "seasons" | "cast" | "reviews";

const detailTabs: ReadonlyArray<{ id: DetailTab; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "seasons", label: "Seasons & Episodes" },
  { id: "cast", label: "Cast & Crew" },
  { id: "reviews", label: "Reviews" },
];

export interface MediaDetailsTabsProps {
  item: DetailItem;
  /** Omitted (or explicitly undefined) when the title is not on the watchlist. */
  watchlistItem?: WatchlistItemDTO | undefined;
  /** Optional content rendered between the header block (warnings included)
   * and the segmented tab bar — the Lead wires the engagement band here
   * (MediaActionsBar + MediaStarRating + CastAvatarGroup). */
  headerSlot?: ReactNode;
  /** Optional mobile-only info panel rendered after the tab panel (desktop
   * keeps the same content in the left sidebar column). */
  infoSlot?: ReactNode;
}

interface SeasonsAccordionProps {
  seasons: MediaSeasonDTO[];
  watchlistItem?: WatchlistItemDTO | undefined;
}

function statusLabel(status: string | null): string | null {
  if (!status) return null;
  const labels: Record<string, string> = {
    RELEASING: "Airing",
    FINISHED: "Finished",
    NOT_YET_RELEASED: "Upcoming",
    PAUSED: "Paused",
    CANCELLED: "Cancelled",
    HIATUS: "Hiatus",
  };
  return labels[status] ?? status.replaceAll("_", " ").toLowerCase();
}

function countdownLabel(airingAt: string): string {
  const difference = new Date(airingAt).getTime() - Date.now();
  if (difference <= 0) return "available now";
  const days = Math.floor(difference / 86_400_000);
  const hours = Math.floor((difference % 86_400_000) / 3_600_000);
  const minutes = Math.floor((difference % 3_600_000) / 60_000);
  if (days > 0) return `in ${days}d ${hours}h`;
  if (hours > 0) return `in ${hours}h ${minutes}m`;
  return `in ${minutes}m`;
}

function PersonTile({ person }: { person: PersonCreditDTO }) {
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-2xl border border-border/80 bg-muted p-3 transition hover:border-accent/30 hover:bg-muted">
      {person.profileUrl ? (
        <img
          src={person.profileUrl}
          alt=""
          className="h-12 w-12 shrink-0 rounded-full object-cover"
          loading="lazy"
        />
      ) : (
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-black text-muted-foreground">
          {person.name.slice(0, 2).toUpperCase()}
        </span>
      )}
      <div className="min-w-0">
        <p
          className="truncate text-sm font-semibold text-muted-foreground"
          title={person.name}
        >
          {person.name}
        </p>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">
          {person.characterOrJob ?? (person.role === "cast" ? "Cast" : "Crew")}
        </p>
      </div>
    </div>
  );
}

function RecommendationTile({
  recommendation,
}: {
  recommendation: MediaRecommendationDTO;
}) {
  return (
    <article className="group min-w-0">
      <div className="poster-action-host relative overflow-hidden rounded-2xl bg-muted">
        <Link
          to={`/title/${recommendation.id}`}
          aria-label={`View ${recommendation.title}`}
          className="block overflow-hidden"
        >
          <Poster
            title={recommendation.title}
            url={recommendation.posterUrl}
            className="aspect-[2/3] w-full transition duration-300 ease-out group-hover:scale-[1.025]"
          />
        </Link>
        <WatchlistPosterAction
          media={{
            id: recommendation.id,
            title: recommendation.title,
            posterUrl: recommendation.posterUrl,
            kind: recommendation.mediaType,
            year: recommendation.year,
            detailResolved: false,
          }}
        />
      </div>
      <Link
        to={`/title/${recommendation.id}`}
        className="mt-2.5 block min-w-0"
        aria-label={`Open details for ${recommendation.id}`}
      >
        <p className="line-clamp-2 text-xs font-semibold leading-snug text-muted-foreground group-hover:text-accent-foreground">
          {recommendation.title}
        </p>
        <p className="mt-1 text-[10px] uppercase tracking-[0.08em] text-muted-foreground">
          {formatMediaTypeLabel(
            recommendation.mediaType,
            recommendation.is_anime_movie,
          )}
          {recommendation.year ? ` · ${recommendation.year}` : ""}
        </p>
      </Link>
    </article>
  );
}

function EmptyTabState({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-border bg-muted px-6 py-12 text-center">
      <p className="text-sm text-muted-foreground">{children}</p>
    </div>
  );
}

/**
 * Accordion of season entries adapted from the coss comp-341 +/- morph
 * pattern: the Radix trigger owns a PlusIcon whose vertical stroke rotates
 * and fades into a minus when the item opens.
 */
export function SeasonsAccordion({
  seasons,
  watchlistItem,
}: SeasonsAccordionProps) {
  const sortedSeasons = [...seasons].sort(
    (a, b) => a.seasonNumber - b.seasonNumber,
  );
  const firstSeason = sortedSeasons[0];

  return (
    <Accordion
      className="w-full"
      collapsible
      type="single"
      {...(firstSeason
        ? { defaultValue: String(firstSeason.seasonNumber) }
        : {})}
    >
      {sortedSeasons.map((season) => {
        const watched =
          watchlistItem?.seasonProgress[String(season.seasonNumber)];
        return (
          <AccordionItem
            className="py-2"
            key={season.seasonNumber}
            value={String(season.seasonNumber)}
          >
            <AccordionPrimitive.Header className="flex">
              <AccordionPrimitive.Trigger className="flex flex-1 items-center justify-between gap-3 rounded-md py-2 text-left font-semibold text-[15px] leading-6 outline-none transition-all focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 [&>svg>path:last-child]:origin-center [&>svg>path:last-child]:transition-all [&>svg>path:last-child]:duration-200 [&[data-state=open]>svg>path:last-child]:rotate-90 [&[data-state=open]>svg>path:last-child]:opacity-0 [&[data-state=open]>svg]:rotate-180">
                <span className="flex min-w-0 flex-col space-y-1">
                  <span className="text-[9px] font-bold uppercase tracking-[0.14em] text-cyan-600 dark:text-cyan-400">
                    Season {season.seasonNumber}
                  </span>
                  <span className="line-clamp-1 text-sm font-semibold text-foreground">
                    {season.name}
                  </span>
                  <span className="text-xs font-normal text-muted-foreground">
                    {season.episodeCount}{" "}
                    {season.episodeCount === 1 ? "episode" : "episodes"} ·{" "}
                    {season.airYear ?? "Year not listed"}
                    {watched !== undefined && (
                      <span className="font-semibold text-emerald-600 dark:text-emerald-300/90">
                        {" "}
                        · {watched} watched
                      </span>
                    )}
                  </span>
                </span>
                <PlusIcon
                  aria-hidden="true"
                  className="pointer-events-none shrink-0 opacity-60 transition-transform duration-200"
                  size={16}
                />
              </AccordionPrimitive.Trigger>
            </AccordionPrimitive.Header>
            <AccordionContent className="text-muted-foreground">
              <div className="flex gap-4">
                <Poster
                  title={season.name}
                  url={season.posterUrl}
                  className="h-28 w-20 shrink-0 rounded-lg"
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">
                    {season.name}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {season.airYear ?? "Year not listed"} ·{" "}
                    {season.episodeCount}{" "}
                    {season.episodeCount === 1 ? "episode" : "episodes"}
                  </p>
                  {watched !== undefined && (
                    <p className="mt-1 text-xs font-semibold text-emerald-600 dark:text-emerald-300/90">
                      {watched} episodes watched
                    </p>
                  )}
                  {/* Drop-in slot: future 21st.dev episode list + video player for this season */}
                </div>
              </div>
            </AccordionContent>
          </AccordionItem>
        );
      })}
    </Accordion>
  );
}

export function MediaDetailsTabs({
  item,
  watchlistItem,
  headerSlot,
  infoSlot,
}: MediaDetailsTabsProps) {
  const [activeTab, setActiveTab] = useState<DetailTab>("overview");
  const totalEpisodes = item.totalEpisodes;
  const runtime = formatRuntime(item.runtimeMinutes);
  const airingStatus = statusLabel(item.status);

  const hasCastContent =
    item.directors.length > 0 ||
    item.cast.length > 0 ||
    item.credits.length > 0 ||
    item.animeStaff.length > 0 ||
    item.animeCharacters.length > 0;
  const hasSimilarContent =
    item.recommendations.length > 0 || item.relations.length > 0;

  function handleTabValueChange(newActiveId: string | null) {
    if (newActiveId === null) return;
    const nextTab = detailTabs.find((tab) => tab.id === newActiveId);
    if (!nextTab) return;
    setActiveTab(nextTab.id);
  }

  function handleTabKeyDown(
    event: ReactKeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % detailTabs.length;
    if (event.key === "ArrowLeft")
      nextIndex = (index - 1 + detailTabs.length) % detailTabs.length;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = detailTabs.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    const nextTab = detailTabs[nextIndex];
    if (!nextTab) return;
    setActiveTab(nextTab.id);
    document.getElementById(`media-tab-${nextTab.id}`)?.focus();
  }

  return (
    <div className="min-w-0">
      <header className="mb-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-cyan">
            {formatMediaTypeLabel(
              item.kind,
              item.is_anime_movie,
              item.originCountries,
              item.originalLanguage,
              item.genres,
            )}
          </span>
          {airingStatus && (
            <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-cyan-700 dark:border-cyan-400/25 dark:bg-cyan-400/10 dark:text-cyan-100">
              {airingStatus}
            </span>
          )}
          {watchlistItem?.isFavorite && (
            <span className="rounded-full border border-rose-400/40 bg-rose-500/10 px-2.5 py-1 text-[10px] font-bold text-destructive dark:border-rose-300/20 dark:bg-rose-300/10">
              ♥ Favorite
            </span>
          )}
        </div>
        <h1 className="mt-2 max-w-5xl text-3xl font-black tracking-[-0.05em] text-foreground sm:text-5xl">
          {item.title}
        </h1>
        {item.originalTitle &&
          item.originalTitle.trim().toLowerCase() !==
            item.title.trim().toLowerCase() && (
            <p className="mt-2 text-sm text-muted-foreground/70">
              {item.originalTitle}
            </p>
          )}
        <div className="mt-4 flex flex-wrap gap-x-3 gap-y-2 text-xs text-muted-foreground/90">
          {item.year && <span>{item.year}</span>}
          {runtime && <span>{runtime}</span>}
          {item.seasonCount !== null && (
            <span>{item.seasonCount} seasons</span>
          )}
          {totalEpisodes !== null && (
            <span>{totalEpisodes} episodes</span>
          )}
          {item.voteAverage !== null && (
            <span className="text-amber-600 dark:text-amber-200">
              ★ {item.voteAverage.toFixed(1)}/10
            </span>
          )}
          {item.averageScore !== null && (
            <span className="text-amber-600 dark:text-amber-200">
              ★ {item.averageScore}%
            </span>
          )}
        </div>
        {item.genres.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {item.genres.map((genre) => (
              <span
                key={genre}
                className="rounded-full border border-border bg-muted px-3 py-1 text-[11px] text-muted-foreground backdrop-blur"
              >
                {genre}
              </span>
            ))}
          </div>
        )}
        {item.nextAiringEpisode && (
          <p className="mt-4 inline-flex max-w-full rounded-xl border border-cyan-500/25 bg-cyan-500/10 px-3 py-2 text-xs font-semibold text-cyan-700 dark:border-cyan-400/20 dark:bg-cyan-400/10 dark:text-cyan-100">
            Episode {item.nextAiringEpisode.episode} ·{" "}
            {formatDate(item.nextAiringEpisode.airingAt)} ·{" "}
            {countdownLabel(item.nextAiringEpisode.airingAt)}
          </p>
        )}
      </header>

      {item.warnings.length > 0 && (
        <div className="mt-6 space-y-2">
          {item.warnings.map((warning) => (
            <p
              key={warning}
              className="rounded-xl border border-amber-500/30 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-400/20 dark:bg-amber-400/5 dark:text-amber-200"
            >
              {warning}
            </p>
          ))}
        </div>
      )}

      {headerSlot !== undefined && (
        <div className="mt-6 min-w-0">{headerSlot}</div>
      )}

      <div className="mt-8 max-w-full">
        <div
          role="tablist"
          aria-label="Media details"
          className="grid w-full grid-cols-2 items-stretch gap-1 rounded-xl border border-border bg-card p-1 sm:inline-flex sm:w-max"
        >
          <AnimatedBackground
            defaultValue={activeTab}
            onValueChange={handleTabValueChange}
            className="rounded-lg border border-border bg-muted"
          >
            {detailTabs.map((tab, index) => (
              <button
                key={tab.id}
                id={`media-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                aria-controls={`media-panel-${tab.id}`}
                tabIndex={activeTab === tab.id ? 0 : -1}
                data-id={tab.id}
                className={`min-h-10 w-full shrink-0 items-center justify-center whitespace-nowrap rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors sm:w-auto sm:px-4 sm:text-sm ${
                  activeTab === tab.id
                    ? "text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
                onKeyDown={(event) => handleTabKeyDown(event, index)}
              >
                {tab.label}
              </button>
            ))}
          </AnimatedBackground>
        </div>
      </div>

      <div
        id={`media-panel-${activeTab}`}
        role="tabpanel"
        aria-labelledby={`media-tab-${activeTab}`}
        tabIndex={0}
        className="min-h-[360px] pt-7 focus-visible:outline-none"
      >
        {activeTab === "overview" && (
          <div className="space-y-9">
            <section aria-labelledby="overview-story-heading">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
                Storyline
              </p>
              <h2
                id="overview-story-heading"
                className="mt-2 text-xl font-bold text-foreground"
              >
                Synopsis
              </h2>
              <p className="mt-3 max-w-4xl whitespace-pre-line text-sm leading-7 text-muted-foreground/90">
                {item.overview || "No synopsis is available for this title yet."}
              </p>
            </section>

            <section aria-labelledby="overview-details-heading">
              <h2
                id="overview-details-heading"
                className="text-lg font-bold text-foreground"
              >
                Details
              </h2>
              <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-5 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    Release
                  </dt>
                  <dd className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                    {formatDate(item.releaseDate)}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    Runtime
                  </dt>
                  <dd className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                    {runtime ?? "Not listed"}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    Episodes
                  </dt>
                  <dd className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                    {totalEpisodes ?? "Not listed"}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    Seasons
                  </dt>
                  <dd className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                    {item.seasonCount ?? "Not listed"}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    Studios
                  </dt>
                  <dd className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                    {item.studios.join(", ") || "Not listed"}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    Source
                  </dt>
                  <dd className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                    {item.source === "tmdb" ? "TMDB" : "AniList"}
                  </dd>
                </div>
              </dl>
            </section>

            {item.trailerYoutubeId && (
              <section aria-labelledby="overview-trailer-heading">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2
                    id="overview-trailer-heading"
                    className="text-lg font-bold text-foreground"
                  >
                    Official Trailer
                  </h2>
                  <a
                    className="text-xs font-semibold text-accent-foreground hover:text-foreground"
                    href={`https://www.youtube.com/watch?v=${encodeURIComponent(item.trailerYoutubeId)}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open on YouTube ↗
                  </a>
                </div>
                <div className="mt-4 aspect-video overflow-hidden rounded-2xl border border-border bg-black shadow-2xl">
                  <iframe
                    src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(item.trailerYoutubeId)}?rel=0`}
                    title={`${item.title} official trailer`}
                    className="h-full w-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              </section>
            )}

            {hasSimilarContent && (
              <>
                {item.recommendations.length > 0 && (
                  <section aria-labelledby="overview-recommendations-heading">
                    <h2
                      id="overview-recommendations-heading"
                      className="text-xl font-bold text-foreground"
                    >
                      Similar & Recommended
                    </h2>
                    <p className="mt-1 text-xs text-muted-foreground">
                      More titles selected from the same catalog and upstream
                      recommendations.
                    </p>
                    <div className="mt-5 grid grid-cols-2 justify-items-center gap-x-3 gap-y-6 sm:grid-cols-4 sm:gap-x-3.5 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8">
                      {item.recommendations.map((recommendation) => (
                        <RecommendationTile
                          key={recommendation.id}
                          recommendation={recommendation}
                        />
                      ))}
                    </div>
                  </section>
                )}

                {item.relations.length > 0 && (
                  <section aria-labelledby="overview-relations-heading">
                    <h2
                      id="overview-relations-heading"
                      className="text-xl font-bold text-foreground"
                    >
                      Connected Titles
                    </h2>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Prequels, sequels, and related anime.
                    </p>
                    <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {item.relations.map((relation) => (
                        <Link
                          key={relation.id}
                          to={`/title/${relation.id}`}
                          className="flex min-w-0 items-center gap-3 rounded-2xl border border-border bg-muted p-3 transition hover:border-accent/35 hover:bg-muted"
                        >
                          <Poster
                            title={relation.title}
                            url={relation.posterUrl}
                            className="h-20 w-14 shrink-0 rounded-xl"
                          />
                          <div className="min-w-0">
                            <p className="line-clamp-2 text-sm font-semibold text-muted-foreground">
                              {relation.title}
                            </p>
                            <p className="mt-1 text-[9px] font-bold uppercase tracking-wider text-cyan">
                              {relation.relationType.replaceAll("_", " ")}
                            </p>
                            {relation.year && (
                              <p className="mt-1 text-[11px] text-muted-foreground">
                                {relation.year}
                              </p>
                            )}
                          </div>
                        </Link>
                      ))}
                    </div>
                  </section>
                )}
              </>
            )}
          </div>
        )}

        {activeTab === "seasons" && (
          <div className="space-y-7">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-foreground">Seasons</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  {item.seasons.length}{" "}
                  {item.seasons.length === 1 ? "season" : "seasons"} ·{" "}
                  {totalEpisodes ?? "?"} episodes total
                </p>
              </div>
              {watchlistItem && item.kind !== "movie" && (
                <span className="rounded-full border border-cyan-500/25 bg-cyan-500/10 px-3 py-1 text-xs font-semibold text-cyan-700 dark:border-cyan-400/20 dark:bg-cyan-400/10 dark:text-cyan-100">
                  {watchlistItem.watchedEpisodes} watched
                </span>
              )}
            </div>

            {item.seasons.length > 0 ? (
              <SeasonsAccordion
                seasons={item.seasons}
                watchlistItem={watchlistItem}
              />
            ) : (
              <EmptyTabState>
                {item.kind === "movie"
                  ? "Movies do not have season listings."
                  : "Season information is not available for this title yet."}
              </EmptyTabState>
            )}
          </div>
        )}

        {activeTab === "cast" && (
          <div className="space-y-9">
            {hasCastContent ? (
              <>
                {item.directors.length > 0 && (
                  <section aria-labelledby="cast-directors-heading">
                    <h2
                      id="cast-directors-heading"
                      className="text-lg font-bold text-foreground"
                    >
                      Directors & Creators
                    </h2>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {item.directors.map((person, index) => (
                        <PersonTile
                          key={`${person.name}-${index}`}
                          person={person}
                        />
                      ))}
                    </div>
                  </section>
                )}

                {item.cast.length > 0 && (
                  <section aria-labelledby="cast-actors-heading">
                    <h2
                      id="cast-actors-heading"
                      className="text-lg font-bold text-foreground"
                    >
                      Cast
                    </h2>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {item.cast.slice(0, 18).map((person, index) => (
                        <PersonTile
                          key={`${person.name}-${index}`}
                          person={person}
                        />
                      ))}
                    </div>
                  </section>
                )}

                {item.credits.length > 0 && (
                  <section aria-labelledby="cast-crew-heading">
                    <h2
                      id="cast-crew-heading"
                      className="text-lg font-bold text-foreground"
                    >
                      Crew & Production
                    </h2>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {item.credits.slice(0, 24).map((person, index) => (
                        <PersonTile
                          key={`${person.name}-${index}`}
                          person={person}
                        />
                      ))}
                    </div>
                  </section>
                )}

                {item.animeCharacters.length > 0 && (
                  <section aria-labelledby="cast-characters-heading">
                    <h2
                      id="cast-characters-heading"
                      className="text-lg font-bold text-foreground"
                    >
                      Characters
                    </h2>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {item.animeCharacters.map((character) => (
                        <div
                          key={character.name}
                          className="flex min-w-0 items-center gap-3 rounded-2xl border border-border/80 bg-muted p-3"
                        >
                          {character.imageUrl ? (
                            <img
                              src={character.imageUrl}
                              alt=""
                              className="h-14 w-14 shrink-0 rounded-xl object-cover"
                              loading="lazy"
                            />
                          ) : (
                            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-muted text-sm font-black text-muted-foreground">
                              {character.name.slice(0, 2).toUpperCase()}
                            </span>
                          )}
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-muted-foreground">
                              {character.name}
                            </p>
                            <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                              {character.voiceActors.length > 0
                                ? `Voiced by ${character.voiceActors.map((actor) => actor.name).join(", ")}`
                                : "Voice cast not listed"}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {item.animeStaff.length > 0 && (
                  <section aria-labelledby="cast-staff-heading">
                    <h2
                      id="cast-staff-heading"
                      className="text-lg font-bold text-foreground"
                    >
                      Anime Staff
                    </h2>
                    <div className="mt-4 flex flex-wrap gap-2">
                      {item.animeStaff.slice(0, 24).map((staff, index) => (
                        <span
                          key={`${staff.name}-${index}`}
                          className="rounded-full border border-border bg-muted px-3 py-1.5 text-xs text-muted-foreground"
                        >
                          <span className="font-semibold text-muted-foreground">
                            {staff.name}
                          </span>{" "}
                          · {staff.role}
                        </span>
                      ))}
                    </div>
                  </section>
                )}
              </>
            ) : (
              <EmptyTabState>
                Cast and crew information is not available for this title yet.
              </EmptyTabState>
            )}
          </div>
        )}

        {activeTab === "reviews" && (
          <div className="rounded-2xl border border-dashed border-border bg-muted px-6 py-16 text-center">
            <p className="text-sm font-semibold text-foreground">
              Reviews are coming soon
            </p>
            <p className="mt-1.5 text-xs text-muted-foreground">
              Personal ratings and community reviews will appear here.
            </p>
            {/* Drop-in slot: future 21st.dev Review Cards (per-user + community reviews) */}
          </div>
        )}
      </div>

      {infoSlot !== undefined && (
        <div className="mt-8 min-w-0 lg:hidden">{infoSlot}</div>
      )}
    </div>
  );
}