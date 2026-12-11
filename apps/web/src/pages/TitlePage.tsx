import {
  parseMediaDetail,
  parseRank,
  RANKS,
  type Rank,
} from "@cine-verse/contracts";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Poster } from "../components/Poster";
import { useProfile } from "../hooks/useProfile";
import { useWatchlistAction } from "../hooks/useWatchlist";
import { edgeGet } from "../lib/edge";
import { errorMessage, formatDate, mediaKindLabel } from "../lib/format";

const offerLabels = { flatrate: "Subscription", free: "Free", ads: "With ads", rent: "Rent", buy: "Buy" };

export function TitlePage() {
  const { mediaId = "" } = useParams();
  const profile = useProfile();
  const country = profile.data?.country ?? undefined;
  const detail = useQuery({
    queryKey: ["media-detail", mediaId, country],
    enabled: Boolean(mediaId),
    queryFn: async ({ signal }) => {
      const body = await edgeGet<unknown>("media-detail", { id: mediaId, country }, signal);
      const parsed = parseMediaDetail(body);
      const warnings = typeof body === "object" && body !== null && "warnings" in body &&
          Array.isArray(body.warnings)
        ? body.warnings.filter((warning): warning is string => typeof warning === "string")
        : [];
      return { ...parsed, warnings };
    },
  });
  const action = useWatchlistAction();
  const [rank, setRank] = useState<Rank>(3);
  const [added, setAdded] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  if (detail.isLoading) return <div className="panel h-[480px] animate-pulse bg-white/3" role="status" />;
  if (detail.error || !detail.data) {
    return <div className="panel mx-auto max-w-xl p-8 text-center"><p className="text-rose-300">{errorMessage(detail.error)}</p><Link to="/watchlist" className="button-secondary mt-5">← Back to watchlist</Link></div>;
  }
  const item = detail.data;

  async function add() {
    setActionError(null);
    try {
      await action.mutateAsync({ type: "add", mediaId: item.id, rank });
      setAdded(true);
    } catch (reason) {
      setActionError(errorMessage(reason));
    }
  }

  return (
    <article>
      <Link to="/watchlist" className="mb-5 inline-flex text-xs font-semibold text-muted hover:text-white">← Back to watchlist</Link>
      <div className="panel overflow-hidden">
        <div className="relative h-40 bg-gradient-to-r from-[#211b39] to-[#102b35] sm:h-64">
          {item.backdropUrl && <img src={item.backdropUrl} alt="" className="h-full w-full object-cover opacity-45" />}
          <div className="absolute inset-0 bg-gradient-to-t from-surface via-transparent to-transparent" />
        </div>
        <div className="relative px-5 pb-6 sm:px-8 sm:pb-8">
          <div className="-mt-24 flex flex-col gap-6 sm:-mt-28 sm:flex-row sm:items-end">
            <Poster title={item.title} url={item.posterUrl} className="h-[225px] w-[150px] shrink-0 rounded-2xl border-4 border-surface shadow-2xl sm:h-[270px] sm:w-[180px]" />
            <div className="min-w-0 flex-1 sm:pb-2">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-cyan">{mediaKindLabel(item.kind)}</p>
              <h1 className="mt-2 text-3xl font-black tracking-[-0.04em] sm:text-4xl">{item.title}</h1>
              {item.originalTitle && item.originalTitle !== item.title && <p className="mt-1 text-sm text-muted">{item.originalTitle}</p>}
              <p className="mt-3 text-sm text-soft">{item.year ?? "Year unknown"}{item.runtimeMinutes ? ` · ${item.runtimeMinutes} min` : ""}{item.episodeCount ? ` · ${item.episodeCount} episodes` : ""}{item.voteAverage !== null ? ` · ★ ${item.voteAverage.toFixed(1)}` : ""}</p>
              <div className="mt-5 flex flex-wrap items-center gap-2">
                <select className="field w-auto min-w-28 py-2.5 text-sm" value={rank} onChange={(event) => setRank(parseRank(Number(event.target.value)))} disabled={action.isPending || added} aria-label="Watchlist priority">
                  {RANKS.map((option) => <option key={option} value={option}>Rank {option}</option>)}
                </select>
                <button className="button-primary" disabled={action.isPending || added} onClick={() => void add()}>{added ? "✓ In your watchlist" : action.isPending ? "Adding…" : "+ Add to watchlist"}</button>
                {item.trailerYoutubeId && <a className="button-secondary" href={`https://www.youtube.com/watch?v=${encodeURIComponent(item.trailerYoutubeId)}`} target="_blank" rel="noreferrer">▶ Trailer on YouTube</a>}
              </div>
              {actionError && <p className="mt-2 text-sm text-rose-300" role="alert">{actionError}</p>}
            </div>
          </div>

          {item.warnings.map((warning) => <p key={warning} className="mt-5 rounded-xl border border-amber-400/20 bg-amber-400/5 p-3 text-xs text-amber-200">{warning}</p>)}
          <div className="mt-8 grid gap-8 lg:grid-cols-[1.4fr_0.8fr]">
            <div>
              <h2 className="text-lg font-bold">The story</h2>
              <p className="mt-3 whitespace-pre-line text-sm leading-7 text-soft">{item.overview || "No synopsis is available for this title yet."}</p>
              {item.genres.length > 0 && <div className="mt-5 flex flex-wrap gap-2">{item.genres.map((genre) => <span key={genre} className="rounded-full border border-line bg-white/3 px-3 py-1 text-xs text-muted">{genre}</span>)}</div>}
              <dl className="mt-7 grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
                <div><dt className="text-xs text-muted">Release</dt><dd className="mt-1 font-medium text-soft">{formatDate(item.releaseDate)}</dd></div>
                <div><dt className="text-xs text-muted">Studios</dt><dd className="mt-1 font-medium text-soft">{item.studios.join(", ") || "Not listed"}</dd></div>
                <div><dt className="text-xs text-muted">Metadata source</dt><dd className="mt-1 font-medium text-soft">{item.source === "tmdb" ? "TMDB" : "AniList"}</dd></div>
              </dl>
            </div>
            <aside className="rounded-2xl border border-line bg-[#0d101b] p-5">
              <h2 className="font-bold">Where to watch</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted">Availability for {item.watchProviderCountry}.</p>
              {item.watchProviders.length ? <ul className="mt-4 space-y-3">{item.watchProviders.map((provider) => <li key={`${provider.id}-${provider.offerType}`}><a className="flex items-center justify-between gap-3 text-sm" href={provider.watchUrl ?? `https://www.themoviedb.org/search?query=${encodeURIComponent(item.title)}`} target="_blank" rel="noopener noreferrer"><span className="font-medium text-soft hover:text-accent-bright">{provider.name}</span><span className="shrink-0 text-[11px] text-muted">{offerLabels[provider.offerType]}</span></a></li>)}</ul> : <p className="mt-4 text-sm leading-relaxed text-muted">No offers are listed for this region. Availability can change; check your provider directly.</p>}
            </aside>
          </div>
        </div>
      </div>

      {item.credits.length > 0 && (
        <section className="mt-8"><h2 className="text-xl font-bold">Cast & creators</h2><div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{item.credits.slice(0, 12).map((credit, index) => <div key={`${credit.personId ?? credit.name}-${index}`} className="rounded-xl border border-line bg-surface p-4"><p className="text-sm font-semibold text-soft">{credit.name}</p><p className="mt-1 text-xs text-muted">{credit.characterOrJob ?? (credit.role === "cast" ? "Cast" : "Crew")}</p></div>)}</div></section>
      )}
    </article>
  );
}
