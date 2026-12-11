import {
  parseMediaDetail,
  parseRank,
  RANKS,
  type MediaRecommendationDTO,
  type PersonCreditDTO,
  type Rank,
} from "@cine-verse/contracts";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { EpisodeProgressStrip } from "../components/EpisodeProgressStrip";
import { Poster } from "../components/Poster";
import { WatchlistPosterAction } from "../components/WatchlistPosterAction";
import { WatchNowModal } from "../components/WatchNowModal";
import { useProfile } from "../hooks/useProfile";
import { useWatchlist, useWatchlistAction } from "../hooks/useWatchlist";
import { useWatchlistEntryEditor } from "../hooks/useWatchlistEntryEditor";
import { edgeGet } from "../lib/edge";
import { errorMessage, formatDate, mediaKindLabel } from "../lib/format";

const offerLabels = {
  flatrate: "Subscription",
  free: "Free",
  ads: "With ads",
  rent: "Rent",
  buy: "Buy",
};

function extractWarnings(value: unknown): string[] {
  if (typeof value !== "object" || value === null || !("warnings" in value)) {
    return [];
  }
  return Array.isArray(value.warnings)
    ? value.warnings.filter((warning): warning is string => typeof warning === "string")
    : [];
}

function formatRuntime(minutes: number | null): string | null {
  if (minutes === null || minutes <= 0) return null;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  if (hours === 0) return `${remainder}m`;
  if (remainder === 0) return `${hours}h`;
  return `${hours}h ${remainder}m`;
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
    <div className="flex min-w-0 items-center gap-3 rounded-xl border border-line bg-[#0d101b] p-3">
      {person.profileUrl ? (
        <img
          src={person.profileUrl}
          alt=""
          className="h-12 w-12 shrink-0 rounded-full object-cover"
          loading="lazy"
        />
      ) : (
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/6 text-sm font-black text-soft">
          {person.name.slice(0, 2).toUpperCase()}
        </span>
      )}
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-soft">{person.name}</p>
        <p className="mt-0.5 truncate text-xs text-muted">
          {person.characterOrJob ?? (person.role === "cast" ? "Cast" : "Crew")}
        </p>
      </div>
    </div>
  );
}

function RecommendationTile({ recommendation }: { recommendation: MediaRecommendationDTO }) {
  return (
    <div className="group w-[150px] shrink-0">
      <div className="poster-action-host relative">
        <Link
          to={`/title/${recommendation.id}`}
          aria-label={`View ${recommendation.title}`}
        >
          <Poster
            title={recommendation.title}
            url={recommendation.posterUrl}
            className="h-[220px] w-full rounded-xl border border-line transition group-hover:border-accent/60"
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
        className="mt-2 block"
        aria-label={`Open details for ${recommendation.title}`}
      >
        <p className="line-clamp-2 text-xs font-semibold leading-snug text-soft group-hover:text-accent-bright">
          {recommendation.title}
        </p>
        <p className="mt-1 text-[10px] text-muted">
          {mediaKindLabel(recommendation.mediaType)}
          {recommendation.year ? ` · ${recommendation.year}` : ""}
        </p>
      </Link>
    </div>
  );
}

export function TitlePage() {
  const { mediaId = "" } = useParams();
  const profile = useProfile();
  const country = profile.data?.country ?? undefined;
  const watchlist = useWatchlist();
  const action = useWatchlistAction();
  const editor = useWatchlistEntryEditor();
  const [watchNowOpen, setWatchNowOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const detail = useQuery({
    queryKey: ["media-detail", mediaId, country],
    enabled: Boolean(mediaId),
    queryFn: async ({ signal }) => {
      const body = await edgeGet<unknown>(
        "media-detail",
        { id: mediaId, country },
        signal,
      );
      return {
        ...parseMediaDetail(body),
        warnings: extractWarnings(body),
      };
    },
  });

  if (detail.isLoading) {
    return <div className="panel h-[560px] animate-pulse bg-white/3" role="status" />;
  }
  if (detail.error || !detail.data) {
    return (
      <div className="panel mx-auto max-w-xl p-8 text-center">
        <p className="text-rose-300">{errorMessage(detail.error)}</p>
        <Link to="/watchlist" className="button-secondary mt-5">← Back to watchlist</Link>
      </div>
    );
  }

  const item = detail.data;
  const watchlistItem = watchlist.data?.find((entry) => entry.mediaId === item.id);
  const membership = editor.membership(item.id);
  const currentRank = watchlistItem?.rank ?? 3;
  const totalEpisodes = item.totalEpisodes;
  const runtime = formatRuntime(item.runtimeMinutes);
  const airingStatus = statusLabel(item.status);
  const editorMedia = {
    id: item.id,
    title: item.title,
    posterUrl: item.posterUrl,
    kind: item.kind,
    year: item.year,
    episodeCount: item.episodeCount,
    totalEpisodes: item.totalEpisodes,
    seasons: item.seasons,
    detailResolved: true,
  };

  async function run(next: Parameters<typeof action.mutateAsync>[0]) {
    setActionError(null);
    try {
      await action.mutateAsync(next);
    } catch (reason) {
      setActionError(errorMessage(reason));
    }
  }

  function changeRank(nextRank: Rank) {
    if (watchlistItem) {
      void run({ type: "rank", mediaId: watchlistItem.mediaId, rank: nextRank });
    }
  }

  return (
    <article className="pb-10">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link to="/watchlist" className="inline-flex text-xs font-semibold text-muted hover:text-white">
          ← Back to watchlist
        </Link>
        <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">
          {item.source === "tmdb" ? "TMDB" : "AniList"} metadata
        </span>
      </div>

      <section className="panel overflow-hidden">
        <div className="relative min-h-[320px] bg-gradient-to-r from-[#211b39] to-[#102b35] sm:min-h-[430px]">
          {item.backdropUrl && (
            <img
              src={item.backdropUrl}
              alt=""
              className="absolute inset-0 h-full w-full object-cover opacity-55"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-surface via-surface/35 to-transparent" />
          <div className="absolute inset-x-0 bottom-0">
            <div className="flex flex-col gap-6 px-5 pb-6 sm:px-8 sm:pb-8 lg:flex-row lg:items-end lg:gap-8">
              <div className="poster-action-host relative shrink-0 self-end">
                <Link
                  to={`/title/${item.id}`}
                  aria-label={`Open details for ${item.title}`}
                  className="block"
                >
                  <Poster
                    title={item.title}
                    url={item.posterUrl}
                    className="h-[250px] w-[170px] shrink-0 rounded-2xl border-4 border-surface shadow-2xl sm:h-[320px] sm:w-[215px]"
                  />
                </Link>
                <WatchlistPosterAction media={editorMedia} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-[0.2em] text-cyan">
                    {mediaKindLabel(item.kind)}
                  </span>
                  {airingStatus && (
                    <span className="rounded-full border border-cyan-400/25 bg-cyan-400/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-cyan-100">
                      {airingStatus}
                    </span>
                  )}
                </div>
                <h1 className="mt-2 max-w-4xl text-3xl font-black tracking-[-0.045em] text-white sm:text-5xl">
                  {item.title}
                </h1>
                {item.originalTitle && item.originalTitle !== item.title && (
                  <p className="mt-2 text-sm text-soft/80">{item.originalTitle}</p>
                )}
                <div className="mt-4 flex flex-wrap gap-x-3 gap-y-2 text-sm text-soft">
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
                        className="rounded-full border border-white/15 bg-black/25 px-3 py-1 text-xs text-soft backdrop-blur"
                      >
                        {genre}
                      </span>
                    ))}
                  </div>
                )}
                {item.nextAiringEpisode && (
                  <p className="mt-4 inline-flex rounded-xl border border-cyan-400/20 bg-cyan-400/10 px-3 py-2 text-xs font-semibold text-cyan-100">
                    Episode {item.nextAiringEpisode.episode} · {formatDate(item.nextAiringEpisode.airingAt)} · {countdownLabel(item.nextAiringEpisode.airingAt)}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="border-t border-line/70 px-5 py-5 sm:px-8">
          <div className="flex flex-wrap items-center gap-2">
            {watchlistItem && (
              <select
                className="field w-auto min-w-32 py-2.5 text-sm"
                value={currentRank}
                disabled={action.isPending}
                aria-label="Watchlist priority"
                onChange={(event) => changeRank(parseRank(Number(event.target.value)))}
              >
                {RANKS.map((option) => <option key={option} value={option}>Rank {option}</option>)}
              </select>
            )}
            <button
              type="button"
              className="button-primary"
              disabled={membership === "unknown"}
              onClick={() => void editor.openEntry(editorMedia)}
            >
              {membership === "unknown"
                ? "Checking watchlist…"
                : watchlistItem
                ? "✎ Edit entry"
                : "+ Add entry"}
            </button>
            {watchlistItem && (
              <button
                type="button"
                className="button-secondary"
                disabled={action.isPending}
                onClick={() => void run({
                  type: watchlistItem.status === "watched" ? "restore" : "watched",
                  mediaId: watchlistItem.mediaId,
                })}
              >
                {watchlistItem.status === "watched" ? "↶ Restore" : "✓ Mark Watched"}
              </button>
            )}
            <button
              type="button"
              className="button-secondary"
              onClick={() => setWatchNowOpen(true)}
            >
              ▶ Watch Now
            </button>
            {item.trailerYoutubeId && (
              <a
                className="button-secondary"
                href={`https://www.youtube.com/watch?v=${encodeURIComponent(item.trailerYoutubeId)}`}
                target="_blank"
                rel="noreferrer"
              >
                Official trailer ↗
              </a>
            )}
          </div>
          {actionError && <p className="mt-3 text-sm text-rose-300" role="alert">{actionError}</p>}
          {watchlistItem && (item.kind === "tv" || item.kind === "anime") && (
            <div className="mt-5 max-w-xl">
              <EpisodeProgressStrip
                watchedEpisodes={watchlistItem.watchedEpisodes}
                totalEpisodes={totalEpisodes}
              />
            </div>
          )}
        </div>
      </section>

      {item.warnings.map((warning) => (
        <p
          key={warning}
          className="mt-5 rounded-xl border border-amber-400/20 bg-amber-400/5 p-3 text-xs text-amber-200"
        >
          {warning}
        </p>
      ))}

      <div className="mt-8 grid gap-8 lg:grid-cols-[1.45fr_0.75fr]">
        <div className="space-y-10">
          <section aria-labelledby="synopsis-heading">
            <h2 id="synopsis-heading" className="text-xl font-bold">Synopsis</h2>
            <p className="mt-3 whitespace-pre-line text-sm leading-7 text-soft">
              {item.overview || "No synopsis is available for this title yet."}
            </p>
            <dl className="mt-6 grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs text-muted">Release</dt>
                <dd className="mt-1 font-medium text-soft">{formatDate(item.releaseDate)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Runtime</dt>
                <dd className="mt-1 font-medium text-soft">{runtime ?? "Not listed"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Episodes</dt>
                <dd className="mt-1 font-medium text-soft">{totalEpisodes ?? "Not listed"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Seasons</dt>
                <dd className="mt-1 font-medium text-soft">{item.seasonCount ?? "Not listed"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Studios</dt>
                <dd className="mt-1 font-medium text-soft">{item.studios.join(", ") || "Not listed"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Source</dt>
                <dd className="mt-1 font-medium text-soft">{item.source === "tmdb" ? "TMDB" : "AniList"}</dd>
              </div>
            </dl>
          </section>

          {item.seasons.length > 0 && (
            <section aria-labelledby="seasons-heading">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 id="seasons-heading" className="text-xl font-bold">Seasons</h2>
                <p className="text-xs text-muted">
                  {item.seasons.length} {item.seasons.length === 1 ? "season" : "seasons"} · {totalEpisodes ?? "?"} episodes total
                </p>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
                {item.seasons.map((season) => (
                  <article
                    key={season.seasonNumber}
                    className="overflow-hidden rounded-2xl border border-line bg-[#0d101b]"
                  >
                    <Poster
                      title={season.name}
                      url={season.posterUrl}
                      className="aspect-[2/3] w-full"
                    />
                    <div className="p-3">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-cyan">
                        Season {season.seasonNumber}
                      </p>
                      <h3 className="mt-1 line-clamp-2 text-sm font-bold leading-snug text-soft">
                        {season.name}
                      </h3>
                      <p className="mt-2 text-[11px] leading-relaxed text-muted">
                        {season.airYear ?? "Year not listed"} · {season.episodeCount} {season.episodeCount === 1 ? "episode" : "episodes"}
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {(item.directors.length > 0 || item.cast.length > 0) && (
            <section aria-labelledby="cast-heading">
              <h2 id="cast-heading" className="text-xl font-bold">Cast & Directors</h2>
              {item.directors.length > 0 && (
                <div className="mt-4">
                  <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">Directors & creators</p>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {item.directors.map((person, index) => (
                      <PersonTile key={`${person.name}-${index}`} person={person} />
                    ))}
                  </div>
                </div>
              )}
              {item.cast.length > 0 && (
                <div className="mt-5">
                  <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">Top cast</p>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {item.cast.slice(0, 12).map((person, index) => (
                      <PersonTile key={`${person.name}-${index}`} person={person} />
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {(item.animeCharacters.length > 0 || item.animeStaff.length > 0) && (
            <section aria-labelledby="anime-cast-heading">
              <h2 id="anime-cast-heading" className="text-xl font-bold">Characters & Staff</h2>
              {item.animeCharacters.length > 0 && (
                <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {item.animeCharacters.map((character, index) => (
                    <div key={`${character.name}-${index}`} className="rounded-xl border border-line bg-[#0d101b] p-3">
                      <div className="flex items-center gap-3">
                        {character.imageUrl ? (
                          <img src={character.imageUrl} alt="" className="h-14 w-14 rounded-xl object-cover" loading="lazy" />
                        ) : (
                          <span className="flex h-14 w-14 items-center justify-center rounded-xl bg-white/6 text-sm font-black text-soft">
                            {character.name.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-soft">{character.name}</p>
                          <p className="mt-1 text-[11px] leading-relaxed text-muted">
                            {character.voiceActors.length > 0
                              ? `Voiced by ${character.voiceActors.map((actor) => actor.name).join(", ")}`
                              : "Voice cast not listed"}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {item.animeStaff.length > 0 && (
                <div className="mt-5 flex flex-wrap gap-2">
                  {item.animeStaff.slice(0, 12).map((staff, index) => (
                    <span key={`${staff.name}-${staff.role}-${index}`} className="rounded-full border border-line bg-white/3 px-3 py-1.5 text-xs text-muted">
                      <span className="font-semibold text-soft">{staff.name}</span> · {staff.role}
                    </span>
                  ))}
                </div>
              )}
            </section>
          )}

          {item.relations.length > 0 && (
            <section aria-labelledby="relations-heading">
              <h2 id="relations-heading" className="text-xl font-bold">Relations</h2>
              <p className="mt-1 text-xs text-muted">Prequels, sequels, and connected anime.</p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {item.relations.map((relation) => (
                  <Link
                    key={`${relation.id}-${relation.relationType}`}
                    to={`/title/${relation.id}`}
                    className="flex items-center gap-3 rounded-xl border border-line bg-[#0d101b] p-3 transition hover:border-accent/50 hover:bg-accent/5"
                  >
                    <Poster title={relation.title} url={relation.posterUrl} className="h-20 w-14 shrink-0 rounded-lg" />
                    <div className="min-w-0">
                      <p className="line-clamp-2 text-sm font-semibold text-soft">{relation.title}</p>
                      <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-cyan">
                        {relation.relationType.replaceAll("_", " ")}
                      </p>
                      {relation.year && <p className="mt-1 text-[11px] text-muted">{relation.year}</p>}
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {item.trailerYoutubeId && (
            <section aria-labelledby="trailer-heading">
              <h2 id="trailer-heading" className="text-xl font-bold">Official Trailer</h2>
              <div className="mt-4 aspect-video overflow-hidden rounded-2xl border border-line bg-black shadow-2xl">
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

        <aside className="space-y-6">
          <div className="rounded-2xl border border-line bg-[#0d101b] p-5">
            <h2 className="font-bold">Where to watch</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Availability for {item.watchProviderCountry}.
            </p>
            {item.watchProviders.length > 0 ? (
              <ul className="mt-4 space-y-3">
                {item.watchProviders.map((provider) => (
                  <li key={`${provider.id}-${provider.offerType}`}>
                    <a
                      className="flex items-center justify-between gap-3 text-sm"
                      href={provider.watchUrl ?? `https://www.themoviedb.org/search?query=${encodeURIComponent(item.title)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <span className="font-medium text-soft hover:text-accent-bright">{provider.name}</span>
                      <span className="shrink-0 text-[11px] text-muted">{offerLabels[provider.offerType]}</span>
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-sm leading-relaxed text-muted">
                No offers are listed for this region. Availability can change; check your provider directly.
              </p>
            )}
            {item.externalStreamingLinks.length > 0 && (
              <div className="mt-5 border-t border-line pt-4">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted">AniList streaming links</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {item.externalStreamingLinks.map((link) => (
                    <a
                      key={`${link.site}-${link.url}`}
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg border border-line bg-white/3 px-2.5 py-1.5 text-xs text-soft hover:border-accent/50"
                    >
                      {link.notes ? `${link.site} · ${link.notes}` : link.site} ↗
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>

          {item.recommendations.length > 0 && (
            <section aria-labelledby="recommendations-heading" className="rounded-2xl border border-line bg-[#0d101b] p-5">
              <h2 id="recommendations-heading" className="font-bold">Similar & Recommended</h2>
              <p className="mt-1 text-xs text-muted">Select a title to open its full detail page.</p>
              <div className="mt-4 flex gap-3 overflow-x-auto pb-2">
                {item.recommendations.map((recommendation) => (
                  <RecommendationTile key={recommendation.id} recommendation={recommendation} />
                ))}
              </div>
            </section>
          )}
        </aside>
      </div>

      {watchNowOpen && (
        <WatchNowModal
          item={{ mediaId: item.id, media: item }}
          onClose={() => setWatchNowOpen(false)}
        />
      )}
    </article>
  );
}
