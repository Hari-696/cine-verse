import { parseMediaDetail } from "@cine-verse/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams, useLocation } from "react-router-dom";
import { TitleSidebar } from "../components/TitleSidebar";
import { MediaActionsBar, PageScrollProgress } from "../components/media/MediaActionsBar";
import { MediaDetailsTabs } from "../components/media/MediaDetailsTabs";
import { CastAvatarGroup, MediaStarRating } from "../components/media/MediaEngagement";
import { WatchNowDialog } from "../components/media/WatchNowDialog";
import { TitleDetailSkeleton } from "../components/ui/media-skeletons";
import { MotionBreadcrumb } from "../components/ui/motion-breadcrumb";
import { useProfile } from "../hooks/useProfile";
import { useWatchlist } from "../hooks/useWatchlist";
import { edgeGet } from "../lib/edge";
import { errorMessage } from "../lib/format";
import { Film, Tv, Sparkles } from "lucide-react";

function extractWarnings(value: unknown): string[] {
  if (typeof value !== "object" || value === null || !("warnings" in value)) {
    return [];
  }
  return Array.isArray(value.warnings)
    ? value.warnings.filter((warning): warning is string => typeof warning === "string")
    : [];
}

function getKindIcon(kind: string) {
  switch (kind) {
    case "movie":
      return <Film className="h-3.5 w-3.5" />;
    case "series":
    case "tv":
      return <Tv className="h-3.5 w-3.5" />;
    case "anime":
    case "anime_movie":
      return <Sparkles className="h-3.5 w-3.5" />;
    default:
      return <Film className="h-3.5 w-3.5" />;
  }
}

function getBrowseCategory(kind: string): string {
  switch (kind) {
    case "movie":
      return "movies";
    case "series":
    case "tv":
      return "series";
    case "anime":
    case "anime_movie":
      return "anime";
    default:
      return "movies";
  }
}

function getBrowseLabel(kind: string): string {
  switch (kind) {
    case "movie":
      return "Movies";
    case "series":
    case "tv":
      return "Series";
    case "anime":
    case "anime_movie":
      return "Anime";
    default:
      return "Movies";
  }
}

export function TitlePage() {
  const { mediaId = "" } = useParams();
  const location = useLocation();
  const profile = useProfile();
  const country = profile.data?.country ?? undefined;
  const watchlist = useWatchlist();
  const [watchNowOpen, setWatchNowOpen] = useState(false);
  const [shareStatus, setShareStatus] = useState("");
  const queryClient = useQueryClient();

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

  // Cache detail under both external ID and canonical UUID keys so navigating
  // between external ID and canonical UUID paths doesn't trigger duplicate
  // media-detail requests.
  if (detail.data) {
    const canonicalId = detail.data.id;
    if (canonicalId !== mediaId) {
      queryClient.setQueryData(["media-detail", canonicalId, country], detail.data);
    }
  }

  if (detail.isLoading) {
    return <TitleDetailSkeleton />;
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

  // Build breadcrumb items for the media detail page
  // Use current location.pathname for the title item to ensure exact match for aria-current="page"
  const breadcrumbItems = [
    {
      label: getBrowseLabel(item.kind),
      href: `/browse/${getBrowseCategory(item.kind)}`,
      icon: getKindIcon(item.kind),
    },
    {
      label: item.title,
      href: location.pathname, // Use current URL to ensure exact match for aria-current="page"
      icon: getKindIcon(item.kind),
    },
  ];

  return (
    <article className="pb-14">
      <PageScrollProgress />
      {/* Motion Breadcrumb - positioned below fixed navbar (h-16 = 64px) with extra spacing */}
      <div className="mx-auto max-w-[1480px] px-4 sm:px-6 lg:px-8 pt-20 pb-4">
        <MotionBreadcrumb items={breadcrumbItems} maxVisibleItems={5} />
      </div>

      <section className="relative isolate h-56 sm:h-72 md:h-80 overflow-hidden">
        {item.backdropUrl && (
          <img
            src={item.backdropUrl}
            alt=""
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/40 to-transparent" />
        <div className="relative mx-auto flex max-w-[1480px] h-full items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <Link
            to="/watchlist"
            className="inline-flex items-center gap-2 text-xs font-semibold text-white transition hover:text-white"
          >
            ← Back to watchlist
          </Link>
        </div>
      </section>

      <div className="relative mx-auto grid max-w-[1480px] gap-8 px-4 sm:px-6 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-12 lg:px-8">
        <div className="-mt-20 lg:-mt-24">
          <TitleSidebar item={item} onWatchNow={() => setWatchNowOpen(true)} />
        </div>
        <div className="min-w-0 pt-4 sm:pt-5">
          <MediaDetailsTabs
            item={item}
            watchlistItem={watchlistItem}
            headerSlot={
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                  <MediaActionsBar
                    title={item.title}
                    onWatchNow={() => setWatchNowOpen(true)}
                    trailerYoutubeId={item.trailerYoutubeId}
                  />
                  <MediaStarRating
                    mediaId={item.id}
                    title={item.title}
                    score={watchlistItem?.userScore ?? null}
                  />
                </div>
                <CastAvatarGroup people={[...item.directors, ...item.cast]} />
                <div className="flex flex-col gap-2 text-xs text-muted-foreground">
                  <button
                    type="button"
                    onClick={async () => {
                      const shareUrl = `${window.location.origin}/media/${item.id}`;
                      try {
                        await navigator.clipboard.writeText(shareUrl);
                        setShareStatus("Share link copied to clipboard.");
                      } catch {
                        setShareStatus("Could not copy share link.");
                      }
                    }}
                    className="inline-flex min-h-10 select-none items-center justify-center self-start rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground shadow-sm transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    Copy share link
                  </button>
                  <p aria-live="polite" role="status" className="min-h-4 text-xs text-muted-foreground">
                    {shareStatus}
                  </p>
                </div>
              </div>
            }
          />
        </div>
      </div>

      <WatchNowDialog
        detail={item}
        open={watchNowOpen}
        onOpenChange={setWatchNowOpen}
      />
    </article>
  );
}