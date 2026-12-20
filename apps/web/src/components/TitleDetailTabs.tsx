import { useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { Link } from "react-router-dom";
import {
  type MediaDetailDTO,
  type MediaRecommendationDTO,
  type PersonCreditDTO,
  type WatchlistItemDTO,
} from "@cine-verse/contracts";

type DetailItem = MediaDetailDTO & { warnings: string[] };
import { Poster } from "./Poster";
import { WatchlistPosterAction } from "./WatchlistPosterAction";
import {
  formatDate,
  formatMediaTypeLabel,
  formatRuntime,
} from "../lib/format";
type DetailTab = "overview" | "seasons" | "cast" | "similar";

const detailTabs: ReadonlyArray<{ id: DetailTab; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "seasons", label: "Seasons" },
  { id: "cast", label: "Cast & Crew" },
  { id: "similar", label: "Similar" },
];

interface TitleDetailTabsProps {
  item: DetailItem;
  watchlistItem: WatchlistItemDTO | undefined;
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
        <p className="truncate text-sm font-semibold text-muted-foreground" title={person.name}>
          {person.name}
        </p>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">
          {person.characterOrJob ?? (person.role === "cast" ? "Cast" : "Crew")}
        </p>
      </div>
    </div>
  );
}

function RecommendationTile({ recommendation }: { recommendation: MediaRecommendationDTO }) {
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
          {formatMediaTypeLabel(recommendation.mediaType, recommendation.is_anime_movie)}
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

export function TitleDetailTabs({ item, watchlistItem }: TitleDetailTabsProps) {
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

  function handleTabKeyDown(
    event: ReactKeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % detailTabs.length;
    if (event.key === "ArrowLeft") nextIndex = (index - 1 + detailTabs.length) % detailTabs.length;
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
            <span className="rounded-full border border-cyan-400/25 bg-cyan-400/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-cyan-100">
              {airingStatus}
            </span>
          )}
          {watchlistItem?.isFavorite && (
            <span className="rounded-full border border-rose-300/20 bg-rose-300/10 px-2.5 py-1 text-[10px] font-bold text-destructive">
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
          {item.seasonCount !== null && <span>{item.seasonCount} seasons</span>}
          {totalEpisodes !== null && <span>{totalEpisodes} episodes</span>}
          {item.voteAverage !== null && (
            <span className="text-amber-200">★ {item.voteAverage.toFixed(1)}/10</span>
          )}
          {item.averageScore !== null && (
            <span className="text-amber-200">★ {item.averageScore}%</span>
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
          <p className="mt-4 inline-flex max-w-full rounded-xl border border-cyan-400/20 bg-cyan-400/10 px-3 py-2 text-xs font-semibold text-cyan-100">
            Episode {item.nextAiringEpisode.episode} · {formatDate(item.nextAiringEpisode.airingAt)} · {countdownLabel(item.nextAiringEpisode.airingAt)}
          </p>
        )}
      </header>

      {item.warnings.length > 0 && (
        <div className="mt-6 space-y-2">
          {item.warnings.map((warning) => (
            <p
              key={warning}
              className="rounded-xl border border-amber-400/20 bg-amber-400/5 p-3 text-xs text-amber-200"
            >
              {warning}
            </p>
          ))}
        </div>
      )}

      <div className="mt-8">
        <div
          className="flex gap-6 overflow-x-auto"
          role="tablist"
          aria-label="Media details"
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
              className={`relative shrink-0 border-b-2 px-0.5 pb-3 text-sm font-semibold transition ${
                activeTab === tab.id
                  ? "border-accent text-foreground"
                  : "border-transparent text-muted-foreground hover:text-muted-foreground"
              }`}
              onClick={() => setActiveTab(tab.id)}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
            >
              {tab.label}
            </button>
          ))}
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
              <h2 id="overview-story-heading" className="mt-2 text-xl font-bold text-foreground">
                Synopsis
              </h2>
              <p className="mt-3 max-w-4xl whitespace-pre-line text-sm leading-7 text-muted-foreground/90">
                {item.overview || "No synopsis is available for this title yet."}
              </p>
            </section>

            <section aria-labelledby="overview-details-heading">
              <h2 id="overview-details-heading" className="text-lg font-bold text-foreground">
                Details
              </h2>
              <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-5 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-sm font-medium text-zinc-900 dark:text-zinc-100">Release</dt>
                  <dd className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{formatDate(item.releaseDate)}</dd>
                </div>
                <div>
                  <dt className="text-sm font-medium text-zinc-900 dark:text-zinc-100">Runtime</dt>
                  <dd className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{runtime ?? "Not listed"}</dd>
                </div>
                <div>
                  <dt className="text-sm font-medium text-zinc-900 dark:text-zinc-100">Episodes</dt>
                  <dd className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{totalEpisodes ?? "Not listed"}</dd>
                </div>
                <div>
                  <dt className="text-sm font-medium text-zinc-900 dark:text-zinc-100">Seasons</dt>
                  <dd className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{item.seasonCount ?? "Not listed"}</dd>
                </div>
                <div>
                  <dt className="text-sm font-medium text-zinc-900 dark:text-zinc-100">Studios</dt>
                  <dd className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{item.studios.join(", ") || "Not listed"}</dd>
                </div>
                <div>
                  <dt className="text-sm font-medium text-zinc-900 dark:text-zinc-100">Source</dt>
                  <dd className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{item.source === "tmdb" ? "TMDB" : "AniList"}</dd>
                </div>
              </dl>
            </section>

            {item.trailerYoutubeId && (
              <section aria-labelledby="overview-trailer-heading">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 id="overview-trailer-heading" className="text-lg font-bold text-foreground">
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
          </div>
        )}

        {activeTab === "seasons" && (
          <div className="space-y-7">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-foreground">Seasons</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  {item.seasons.length} {item.seasons.length === 1 ? "season" : "seasons"} · {totalEpisodes ?? "?"} episodes total
                </p>
              </div>
              {watchlistItem && item.kind !== "movie" && (
                <span className="rounded-full border border-cyan-400/20 bg-cyan-400/10 px-3 py-1 text-xs font-semibold text-cyan-100">
                  {watchlistItem.watchedEpisodes} watched
                </span>
              )}
            </div>

            {item.seasons.length > 0 ? (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
                {item.seasons.map((season) => {
                  const watched = watchlistItem?.seasonProgress[String(season.seasonNumber)];
                  return (
                    <article
                      key={season.seasonNumber}
                      className="group min-w-0 overflow-hidden rounded-2xl border border-border bg-muted transition hover:border-accent/35"
                    >
                      <Poster
                        title={season.name}
                        url={season.posterUrl}
                        className="aspect-[2/3] w-full"
                      />
                      <div className="p-3.5">
                        <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-cyan">
                          Season {season.seasonNumber}
                        </p>
                        <h3 className="mt-1 line-clamp-2 text-sm font-bold leading-snug text-muted-foreground group-hover:text-foreground">
                          {season.name}
                        </h3>
                        <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                          {season.airYear ?? "Year not listed"} · {season.episodeCount} {season.episodeCount === 1 ? "episode" : "episodes"}
                        </p>
                        {watched !== undefined && (
                          <p className="mt-1 text-[10px] font-semibold text-emerald-300/90">
                            {watched} watched
                          </p>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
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
                    <h2 id="cast-directors-heading" className="text-lg font-bold text-foreground">
                      Directors & Creators
                    </h2>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {item.directors.map((person, index) => (
                        <PersonTile key={`${person.name}-${index}`} person={person} />
                      ))}
                    </div>
                  </section>
                )}

                {item.cast.length > 0 && (
                  <section aria-labelledby="cast-actors-heading">
                    <h2 id="cast-actors-heading" className="text-lg font-bold text-foreground">
                      Cast
                    </h2>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {item.cast.slice(0, 18).map((person, index) => (
                        <PersonTile key={`${person.name}-${index}`} person={person} />
                      ))}
                    </div>
                  </section>
                )}

                {item.credits.length > 0 && (
                  <section aria-labelledby="cast-crew-heading">
                    <h2 id="cast-crew-heading" className="text-lg font-bold text-foreground">
                      Crew & Production
                    </h2>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {item.credits.slice(0, 24).map((person, index) => (
                        <PersonTile key={`${person.name}-${index}`} person={person} />
                      ))}
                    </div>
                  </section>
                )}

                {item.animeCharacters.length > 0 && (
                  <section aria-labelledby="cast-characters-heading">
                    <h2 id="cast-characters-heading" className="text-lg font-bold text-foreground">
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
                            <p className="truncate text-sm font-semibold text-muted-foreground">{character.name}</p>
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
                    <h2 id="cast-staff-heading" className="text-lg font-bold text-foreground">
                      Anime Staff
                    </h2>
                    <div className="mt-4 flex flex-wrap gap-2">
                      {item.animeStaff.slice(0, 24).map((staff, index) => (
                        <span
                          key={`${staff.name}-${index}`}
                          className="rounded-full border border-border bg-muted px-3 py-1.5 text-xs text-muted-foreground"
                        >
                          <span className="font-semibold text-muted-foreground">{staff.name}</span> · {staff.role}
                        </span>
                      ))}
                    </div>
                  </section>
                )}
              </>
            ) : (
              <EmptyTabState>Cast and crew information is not available for this title yet.</EmptyTabState>
            )}
          </div>
        )}

        {activeTab === "similar" && (
          <div className="space-y-10">
            {hasSimilarContent ? (
              <>
                {item.recommendations.length > 0 && (
                  <section aria-labelledby="similar-recommendations-heading">
                    <h2 id="similar-recommendations-heading" className="text-xl font-bold text-foreground">
                      Similar & Recommended
                    </h2>
                    <p className="mt-1 text-xs text-muted-foreground">
                      More titles selected from the same catalog and upstream recommendations.
                    </p>
                    <div className="mt-5 grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-4 sm:gap-x-3.5 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8 justify-items-center">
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
                  <section aria-labelledby="similar-relations-heading">
                    <h2 id="similar-relations-heading" className="text-xl font-bold text-foreground">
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
                            <p className="line-clamp-2 text-sm font-semibold text-muted-foreground">{relation.title}</p>
                            <p className="mt-1 text-[9px] font-bold uppercase tracking-wider text-cyan">
                              {relation.relationType.replaceAll("_", " ")}
                            </p>
                            {relation.year && (
                              <p className="mt-1 text-[11px] text-muted-foreground">{relation.year}</p>
                            )}
                          </div>
                        </Link>
                      ))}
                    </div>
                  </section>
                )}
              </>
            ) : (
              <EmptyTabState>Similar titles are not available for this title yet.</EmptyTabState>
            )}
          </div>
        )}
      </div>
    </div>
  );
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
