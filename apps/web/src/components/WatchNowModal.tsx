import {
  parseMediaDetail,
  type ExternalStreamingLinkDTO,
  type MediaSummaryDTO,
  type WatchProviderOfferType,
} from "@cine-verse/contracts";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useProfile } from "../hooks/useProfile";
import { edgeGet } from "../lib/edge";
import { errorMessage } from "../lib/format";

interface WatchNowModalProps {
  item: {
    mediaId: string;
    media: MediaSummaryDTO;
  };
  onClose: () => void;
}

const providerGroups: Array<{
  offerType: WatchProviderOfferType;
  label: string;
  description: string;
}> = [
  {
    offerType: "flatrate",
    label: "Subscription",
    description: "Included with a streaming subscription",
  },
  {
    offerType: "free",
    label: "Free",
    description: "Available to watch for free",
  },
  {
    offerType: "ads",
    label: "With ads",
    description: "Available with advertising",
  },
  {
    offerType: "rent",
    label: "Rent",
    description: "Available as a timed rental",
  },
  {
    offerType: "buy",
    label: "Buy",
    description: "Available for a one-time purchase",
  },
];

function anilistFaviconUrl(url: string): string | null {
  try {
    const hostname = new URL(url).hostname;
    if (!hostname) return null;
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostname)}&sz=128`;
  } catch {
    return null;
  }
}

function AniListStreamingLinkTile({ link }: { link: ExternalStreamingLinkDTO }) {
  const [faviconFailed, setFaviconFailed] = useState(false);
  const [iconFailed, setIconFailed] = useState(false);
  const faviconUrl = anilistFaviconUrl(link.url);
  const usingAniListIcon = (!faviconUrl || faviconFailed) && Boolean(link.icon) && !iconFailed;
  const label = link.notes ? `${link.site} (${link.notes})` : link.site;

  return (
    <a
      className="flex items-center gap-3 rounded-xl border border-border bg-muted p-3 transition hover:border-accent/50 hover:bg-accent/5"
      href={link.url}
      target="_blank"
      rel="noopener noreferrer"
      onMouseDown={(event) => event.stopPropagation()}
    >
      <span
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted p-1.5"
        style={usingAniListIcon && link.color ? { backgroundColor: link.color } : undefined}
        aria-hidden="true"
      >
        {faviconUrl && !faviconFailed
          ? (
            <img
              src={faviconUrl}
              alt=""
              className="h-full w-full object-contain"
              onError={() => setFaviconFailed(true)}
            />
          )
          : link.icon && !iconFailed
          ? (
            <img
              src={link.icon}
              alt=""
              className="h-full w-full p-1.5 object-contain"
              onError={() => setIconFailed(true)}
            />
          )
          : (
            <span className="text-xs font-bold text-muted-foreground">
              {link.site.slice(0, 2).toUpperCase()}
            </span>
          )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-muted-foreground" title={label}>
          {label}
        </span>
        {link.language && (
          <span className="block text-[11px] text-muted-foreground">{link.language}</span>
        )}
      </span>
      <span className="text-xs text-muted-foreground">↗</span>
    </a>
  );
}

export function WatchNowModal({ item, onClose }: WatchNowModalProps) {
  const profile = useProfile();
  const country = profile.data?.country ?? undefined;
  const detail = useQuery({
    queryKey: ["media-detail", item.mediaId, country],
    enabled: profile.isSuccess,
    queryFn: async ({ signal }) => {
      const body = await edgeGet<unknown>(
        "media-detail",
        { id: item.mediaId, country },
        signal,
      );
      return parseMediaDetail(body);
    },
  });

  useEffect(() => {
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  const tmdbSearch = `https://www.themoviedb.org/search?query=${encodeURIComponent(item.media.title)}`;
  const selectedCountry = detail.data?.watchProviderCountry ?? country ?? "IN";
  const providers = detail.data?.watchProviders ?? [];
  const streamingLinks = detail.data?.externalStreamingLinks ?? [];
  const tmdbLink = detail.data?.tmdbId
    ? detail.data.tmdbMediaKind
      ? `https://www.themoviedb.org/${detail.data.tmdbMediaKind}/${detail.data.tmdbId}`
      : tmdbSearch
    : null;
  const anilistLink = detail.data?.anilistId
    ? `https://anilist.co/anime/${detail.data.anilistId}`
    : null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="panel max-h-[min(760px,90vh)] w-full max-w-2xl overflow-y-auto bg-[#10131f] p-5 shadow-2xl sm:p-7"
        role="dialog"
        aria-modal="true"
        aria-labelledby="watch-now-title"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-cyan">Watch now</p>
            <h2 id="watch-now-title" className="mt-2 text-2xl font-black tracking-[-0.03em]">
              {item.media.title}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">Availability for {selectedCountry}</p>
          </div>
          <button
            type="button"
            className="button-ghost h-9 w-9 text-xl"
            aria-label="Close Watch Now"
            autoFocus
            onClick={onClose}
          >
            ×
          </button>
        </div>

        {detail.isLoading && (
          <div className="mt-6 space-y-3" role="status">
            <div className="h-16 animate-pulse rounded-xl bg-white/4" />
            <div className="h-16 animate-pulse rounded-xl bg-white/4" />
          </div>
        )}

        {detail.error && (
          <div className="mt-6 rounded-xl border border-amber-400/20 bg-amber-400/5 p-4 text-sm text-amber-200">
            {errorMessage(detail.error)} Provider details are temporarily unavailable.
          </div>
        )}

        {detail.data && (
          <div className="mt-6 space-y-6">
            {providerGroups.map((group) => {
              const offers = providers.filter((provider) => provider.offerType === group.offerType);
              if (offers.length === 0) return null;
              return (
                <section key={group.offerType} aria-labelledby={`watch-${group.offerType}-heading`}>
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 id={`watch-${group.offerType}-heading`} className="font-bold">
                      {group.label}
                    </h3>
                    <p className="text-[11px] text-muted-foreground">{group.description}</p>
                  </div>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {offers.map((provider) => {
                      const href = provider.watchUrl ?? tmdbSearch;
                      return (
                        <a
                          key={`${provider.id}-${provider.offerType}`}
                          className="flex items-center gap-3 rounded-xl border border-border bg-muted p-3 transition hover:border-accent/50 hover:bg-accent/5"
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          onMouseDown={(event) => event.stopPropagation()}
                        >
                          {provider.logoUrl
                            ? (
                              <img
                                src={provider.logoUrl}
                                alt=""
                                className="h-9 w-9 rounded-lg object-contain"
                              />
                            )
                            : (
                              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/5 text-xs font-bold text-muted-foreground">
                                {provider.name.slice(0, 2).toUpperCase()}
                              </span>
                            )}
                          <span className="min-w-0 flex-1 truncate text-sm font-semibold text-muted-foreground">
                            {provider.name}
                          </span>
                          <span className="text-xs text-muted-foreground">↗</span>
                        </a>
                      );
                    })}
                  </div>
                </section>
              );
            })}

            {streamingLinks.length > 0 && (
              <section aria-labelledby="watch-anilist-streaming-heading">
                <div className="flex items-baseline justify-between gap-3">
                  <h3 id="watch-anilist-streaming-heading" className="font-bold">
                    Streaming Platforms (AniList)
                  </h3>
                  <p className="text-[11px] text-muted-foreground">
                    Global AniList listings · availability varies by region
                  </p>
                </div>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {streamingLinks.map((link, index) => (
                    <AniListStreamingLinkTile
                      key={`${link.site}-${link.url}-${link.color ?? ""}-${link.language ?? ""}-${link.notes ?? ""}-${link.icon ?? ""}-${index}`}
                      link={link}
                    />
                  ))}
                </div>
              </section>
            )}

            {providers.length === 0 && streamingLinks.length === 0 && (
              <div className="rounded-xl border border-dashed border-border bg-white/[2%] p-5 text-center">
                <p className="text-sm font-semibold text-muted-foreground">No streaming offers are listed for {selectedCountry}.</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Availability changes over time. Use a catalog link below to check the latest options.
                </p>
              </div>
            )}

            {(tmdbLink || anilistLink) && (
              <footer className="flex flex-wrap gap-2">
                {tmdbLink && (
                  <a
                    className="button-secondary text-xs"
                    href={tmdbLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    onMouseDown={(event) => event.stopPropagation()}
                  >
                    Find on TMDB ↗
                  </a>
                )}
                {anilistLink && (
                  <a
                    className="button-secondary text-xs"
                    href={anilistLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    onMouseDown={(event) => event.stopPropagation()}
                  >
                    Find on AniList ↗
                  </a>
                )}
              </footer>
            )}
          </div>
        )}

        <p className="mt-6 border-t border-border pt-4 text-[10px] leading-relaxed text-muted-foreground">
          Availability information is provided by JustWatch via TMDB. This product uses the TMDB API but is not
          endorsed or certified by TMDB. No video is hosted by Cine-Verse.
        </p>
      </section>
    </div>
  );
}
