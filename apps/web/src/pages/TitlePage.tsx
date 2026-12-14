import { parseMediaDetail } from "@cine-verse/contracts";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { TitleSidebar } from "../components/TitleSidebar";
import { TitleDetailTabs } from "../components/TitleDetailTabs";
import { WatchNowModal } from "../components/WatchNowModal";
import { useProfile } from "../hooks/useProfile";
import { useWatchlist } from "../hooks/useWatchlist";
import { edgeGet } from "../lib/edge";
import { errorMessage } from "../lib/format";

function extractWarnings(value: unknown): string[] {
  if (typeof value !== "object" || value === null || !("warnings" in value)) {
    return [];
  }
  return Array.isArray(value.warnings)
    ? value.warnings.filter((warning): warning is string => typeof warning === "string")
    : [];
}

export function TitlePage() {
  const { mediaId = "" } = useParams();
  const profile = useProfile();
  const country = profile.data?.country ?? undefined;
  const watchlist = useWatchlist();
  const [watchNowOpen, setWatchNowOpen] = useState(false);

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
    return (
      <div className="pb-12" role="status">
        <div className="h-[390px] animate-pulse bg-muted" />
        <div className="mx-auto -mt-52 grid max-w-[1480px] gap-10 px-4 sm:px-6 lg:grid-cols-[260px_minmax(0,1fr)] lg:px-8">
          <div className="aspect-[2/3] w-full max-w-[260px] animate-pulse rounded-2xl bg-muted" />
          <div className="min-w-0 space-y-5 pt-10">
            <div className="h-12 max-w-3xl animate-pulse rounded-xl bg-muted" />
            <div className="h-4 max-w-xl animate-pulse rounded bg-border" />
            <div className="h-12 animate-pulse rounded-xl bg-muted" />
            <div className="h-80 animate-pulse rounded-2xl bg-muted" />
          </div>
        </div>
      </div>
    );
  }

  if (detail.error || !detail.data) {
    return (
      <div className="panel mx-auto max-w-xl p-8 text-center">
        <p className="text-destructive">{errorMessage(detail.error)}</p>
        <Link to="/watchlist" className="button-secondary mt-5">← Back to watchlist</Link>
      </div>
    );
  }

  const item = detail.data;
  const watchlistItem = watchlist.data?.find((entry) => entry.mediaId === item.id);

  return (
    <article className="pb-14">
      <section className="relative isolate h-48 sm:h-64 overflow-hidden border-b border-border">
        {item.backdropUrl && (
          <img
            src={item.backdropUrl}
            alt=""
            className="absolute inset-0 h-full w-full object-cover opacity-20"
          />
        )}
        <div className="absolute inset-0 bg-black/75" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/45 to-black/30" />
        <div className="relative mx-auto flex max-w-[1480px] h-full items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <Link
            to="/watchlist"
            className="inline-flex items-center gap-2 text-xs font-semibold text-muted-foreground/80 transition hover:text-foreground"
          >
            ← Back to watchlist
          </Link>
          <span className="rounded-full border border-border bg-muted px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground backdrop-blur-md">
            {item.source === "tmdb" ? "TMDB" : "AniList"} metadata
          </span>
        </div>
      </section>

      <div className="relative z-10 mx-auto -mt-20 grid max-w-[1480px] gap-8 px-4 sm:px-6 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-12 lg:px-8">
        <TitleSidebar item={item} onWatchNow={() => setWatchNowOpen(true)} />
        <div className="min-w-0">
          <TitleDetailTabs item={item} watchlistItem={watchlistItem} />
        </div>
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
