import type {
  ExternalStreamingLinkDTO,
  MediaDetailDTO,
  WatchProviderDTO,
  WatchProviderOfferType,
} from "@cine-verse/contracts";
import { useState } from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface WatchNowDialogProps {
  /** Already-fetched media detail (TitlePage owns the query); the dialog never fetches. */
  detail: MediaDetailDTO;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const STREAM_OFFER_TYPES: readonly WatchProviderOfferType[] = ["flatrate", "free", "ads"];

const OFFER_SUBLABELS: Partial<Record<WatchProviderOfferType, string>> = {
  flatrate: "Included with a subscription",
  free: "Free",
  ads: "With ads",
};

function anilistFaviconUrl(url: string): string | null {
  try {
    const hostname = new URL(url).hostname;
    if (!hostname) return null;
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostname)}&sz=128`;
  } catch {
    return null;
  }
}

interface ProviderTileProps {
  provider: WatchProviderDTO;
  /** TMDB search fallback used when the provider exposes no direct watch URL. */
  fallbackHref: string;
  sublabel?: string;
}

function ProviderTile({ provider, fallbackHref, sublabel }: ProviderTileProps) {
  return (
    <a
      className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 transition hover:border-accent/40 hover:bg-muted"
      href={provider.watchUrl ?? fallbackHref}
      target="_blank"
      rel="noopener noreferrer"
    >
      {provider.logoUrl !== null ? (
        <img
          src={provider.logoUrl}
          alt=""
          className="h-9 w-9 shrink-0 rounded-lg object-contain"
          loading="lazy"
        />
      ) : (
        <span
          aria-hidden="true"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-xs font-bold text-muted-foreground"
        >
          {provider.name.slice(0, 2).toUpperCase()}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-foreground" title={provider.name}>
          {provider.name}
        </span>
        {sublabel !== undefined && (
          <span className="block truncate text-[11px] text-muted-foreground">{sublabel}</span>
        )}
      </span>
      <span aria-hidden="true" className="shrink-0 text-xs text-muted-foreground">
        ↗
      </span>
    </a>
  );
}

function ExternalLinkTile({ link }: { link: ExternalStreamingLinkDTO }) {
  const [faviconFailed, setFaviconFailed] = useState(false);
  const [iconFailed, setIconFailed] = useState(false);
  const faviconUrl = anilistFaviconUrl(link.url);
  const showFavicon = faviconUrl !== null && !faviconFailed;
  const showIcon = !showFavicon && link.icon !== null && !iconFailed;
  const label = link.notes ? `${link.site} (${link.notes})` : link.site;
  const iconStyle =
    showIcon && link.color !== null ? { backgroundColor: link.color } : null;

  return (
    <a
      className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 transition hover:border-accent/40 hover:bg-muted"
      href={link.url}
      target="_blank"
      rel="noopener noreferrer"
    >
      <span
        aria-hidden="true"
        className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted p-1"
        {...(iconStyle !== null ? { style: iconStyle } : {})}
      >
        {showFavicon && faviconUrl !== null ? (
          <img
            src={faviconUrl}
            alt=""
            className="h-full w-full object-contain"
            loading="lazy"
            onError={() => setFaviconFailed(true)}
          />
        ) : link.icon !== null && !iconFailed ? (
          <img
            src={link.icon}
            alt=""
            className="h-full w-full object-contain"
            loading="lazy"
            onError={() => setIconFailed(true)}
          />
        ) : (
          <span className="text-xs font-bold text-muted-foreground">
            {link.site.slice(0, 2).toUpperCase()}
          </span>
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-foreground" title={label}>
          {label}
        </span>
        {link.language !== null && (
          <span className="block truncate text-[11px] text-muted-foreground">{link.language}</span>
        )}
      </span>
      <span aria-hidden="true" className="shrink-0 text-xs text-muted-foreground">
        ↗
      </span>
    </a>
  );
}

/**
 * Watch-now availability dialog for a media title: streaming provider offers
 * (grouped Stream / Rent / Buy), AniList global streaming links, catalog
 * fallbacks, and the JustWatch/TMDB attribution footer. Controlled by the
 * caller — it renders the already-fetched `MediaDetailDTO` and performs no
 * data fetching of its own.
 */
export function WatchNowDialog({ detail, open, onOpenChange }: WatchNowDialogProps) {
  const providers = detail.watchProviders;
  const streamingLinks = detail.externalStreamingLinks;
  const tmdbSearchFallback = `https://www.themoviedb.org/search?query=${encodeURIComponent(detail.title)}`;

  const streamProviders = providers.filter((provider) =>
    STREAM_OFFER_TYPES.includes(provider.offerType),
  );
  const rentProviders = providers.filter((provider) => provider.offerType === "rent");
  const buyProviders = providers.filter((provider) => provider.offerType === "buy");

  const tmdbLink =
    detail.tmdbId !== null
      ? `https://www.themoviedb.org/${detail.tmdbMediaKind ?? "movie"}/${detail.tmdbId}`
      : null;
  const anilistLink =
    detail.anilistId !== null ? `https://anilist.co/anime/${detail.anilistId}` : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85dvh] flex-col gap-0 p-0 sm:max-h-[min(640px,80vh)] sm:max-w-lg [&>button:last-child]:right-2 [&>button:last-child]:top-2">
        <DialogHeader className="contents space-y-0 text-left">
          <DialogTitle className="border-b px-6 py-4 pr-14 text-base">
            <span className="block text-[11px] font-bold uppercase leading-none tracking-[0.2em] text-muted-foreground">
              Watch now
            </span>
            <span
              className="mt-1.5 block truncate text-base font-semibold leading-snug text-foreground"
              title={detail.title}
            >
              {detail.title}
            </span>
            <span className="mt-1 block text-xs font-normal leading-none text-muted-foreground">
              Availability for {detail.watchProviderCountry}
            </span>
          </DialogTitle>
          <DialogDescription className="sr-only">
            Streaming availability for {detail.title} in {detail.watchProviderCountry}.
          </DialogDescription>

          <div className="overflow-y-auto px-6 py-5">
            <div className="space-y-6">
              {streamProviders.length > 0 && (
                <section aria-labelledby="watch-now-stream-heading">
                  <div className="flex items-baseline justify-between gap-3">
                    <h3
                      id="watch-now-stream-heading"
                      className="text-sm font-semibold text-foreground"
                    >
                      Stream
                    </h3>
                    <p className="text-[11px] text-muted-foreground">
                      Subscription, free, and ad-supported
                    </p>
                  </div>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {streamProviders.map((provider) => {
                      const sublabel = OFFER_SUBLABELS[provider.offerType];
                      return (
                        <ProviderTile
                          key={`${provider.id}-${provider.offerType}`}
                          provider={provider}
                          fallbackHref={tmdbSearchFallback}
                          {...(sublabel !== undefined ? { sublabel } : {})}
                        />
                      );
                    })}
                  </div>
                </section>
              )}

              {rentProviders.length > 0 && (
                <section aria-labelledby="watch-now-rent-heading">
                  <div className="flex items-baseline justify-between gap-3">
                    <h3
                      id="watch-now-rent-heading"
                      className="text-sm font-semibold text-foreground"
                    >
                      Rent
                    </h3>
                    <p className="text-[11px] text-muted-foreground">
                      Available as a timed rental
                    </p>
                  </div>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {rentProviders.map((provider) => (
                      <ProviderTile
                        key={`${provider.id}-${provider.offerType}`}
                        provider={provider}
                        fallbackHref={tmdbSearchFallback}
                      />
                    ))}
                  </div>
                </section>
              )}

              {buyProviders.length > 0 && (
                <section aria-labelledby="watch-now-buy-heading">
                  <div className="flex items-baseline justify-between gap-3">
                    <h3
                      id="watch-now-buy-heading"
                      className="text-sm font-semibold text-foreground"
                    >
                      Buy
                    </h3>
                    <p className="text-[11px] text-muted-foreground">Available to purchase</p>
                  </div>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {buyProviders.map((provider) => (
                      <ProviderTile
                        key={`${provider.id}-${provider.offerType}`}
                        provider={provider}
                        fallbackHref={tmdbSearchFallback}
                      />
                    ))}
                  </div>
                </section>
              )}

              {streamingLinks.length > 0 && (
                <section aria-labelledby="watch-now-anilist-heading">
                  <div className="flex items-baseline justify-between gap-3">
                    <h3
                      id="watch-now-anilist-heading"
                      className="text-sm font-semibold text-foreground"
                    >
                      AniList streaming platforms
                    </h3>
                    <p className="text-[11px] text-muted-foreground">
                      Global listings · availability varies by region
                    </p>
                  </div>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {streamingLinks.map((link, index) => (
                      <ExternalLinkTile
                        key={`${link.site}-${link.url}-${link.color ?? ""}-${link.language ?? ""}-${link.notes ?? ""}-${link.icon ?? ""}-${index}`}
                        link={link}
                      />
                    ))}
                  </div>
                </section>
              )}

              {providers.length === 0 && streamingLinks.length === 0 && (
                <div className="rounded-xl border border-dashed border-border bg-muted/40 p-5 text-center">
                  <p className="text-sm font-medium text-foreground">
                    No streaming offers are listed for {detail.watchProviderCountry}.
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    Availability changes over time. Use a catalog link below to check the latest
                    options.
                  </p>
                </div>
              )}

              {(tmdbLink !== null || anilistLink !== null) && (
                <div className="flex flex-wrap gap-2">
                  {tmdbLink !== null && (
                    <a
                      className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground transition hover:border-accent/40 hover:bg-muted"
                      href={tmdbLink}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Find on TMDB ↗
                    </a>
                  )}
                  {anilistLink !== null && (
                    <a
                      className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground transition hover:border-accent/40 hover:bg-muted"
                      href={anilistLink}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Find on AniList ↗
                    </a>
                  )}
                </div>
              )}

              <p className="border-t border-border pt-4 text-[10px] leading-relaxed text-muted-foreground">
                Availability information is provided by JustWatch via TMDB. This product uses the
                TMDB API but is not endorsed or certified by TMDB. No video is hosted by Abhinayam.
              </p>
            </div>
          </div>
        </DialogHeader>
      </DialogContent>
    </Dialog>
  );
}