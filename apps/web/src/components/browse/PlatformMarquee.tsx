import { useRef } from "react";
import type { CSSProperties, FocusEvent } from "react";

import { Marquee } from "@/components/ui/marquee";
import { cn } from "@/lib/utils";

export interface Platform {
  name: string;
  /** Subtle brand-tinted accent used for the pill's dot/mark. */
  tint: string;
}

/**
 * Streaming platforms offered as filter facets, tuned so every tint reads on
 * both the obsidian (#090B10) dark surface and the alabaster (#FAF8F5) light
 * surface.
 */
// eslint-disable-next-line react-refresh/only-export-components -- static brand/tint table for the browse filter API; eslint-plugin-react-refresh 0.4.x cannot whitelist ArrayExpression exports even with allowConstantExport
export const PLATFORMS: Platform[] = [
  { name: "Netflix", tint: "#E50914" },
  { name: "Prime Video", tint: "#00A8E1" },
  { name: "Apple TV+", tint: "#A1A1AA" },
  { name: "Disney+ Hotstar", tint: "#1F80E0" },
  { name: "JioCinema", tint: "#0FBA81" },
  { name: "Crunchyroll", tint: "#F47521" },
  { name: "MUBI", tint: "#10BBD4" },
  { name: "SonyLIV", tint: "#C29A4B" },
  { name: "Zee5", tint: "#9D4EDD" },
  { name: "Aha", tint: "#FF6B35" },
];

interface PlatformMarqueeProps {
  /** Name of the currently selected streaming provider, if any. */
  activeProvider?: string | null;
  /** Called with the toggled provider name, or `null` when toggling one off. */
  onSelectProvider?: (provider: string | null) => void;
  /** Optional small muted caption rendered above the strip. */
  label?: string;
  className?: string;
}

interface PlatformPillProps {
  platform: Platform;
  isActive: boolean;
  /** `undefined` renders a static span instead of an interactive button. */
  onToggle: ((provider: string | null) => void) | undefined;
}

const PILL_BASE_CLASSES =
  "group inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition-colors";

function PlatformPill({ platform, isActive, onToggle }: PlatformPillProps) {
  const pillStyle = { "--pill-tint": platform.tint } as CSSProperties;

  const dot = (
    <span
      aria-hidden="true"
      className={cn(
        "size-2 shrink-0 rounded-full",
        isActive && "ring-1 ring-black/10 dark:ring-white/20",
        onToggle && "group-hover:shadow-[0_0_6px_var(--pill-tint)]",
      )}
      style={{ backgroundColor: platform.tint }}
    />
  );

  const pillClasses = cn(
    PILL_BASE_CLASSES,
    isActive
      ? "border-primary bg-primary text-primary-foreground"
      : "border-border bg-card text-foreground",
    onToggle
      ? "cursor-pointer hover:border-(--pill-tint) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      : "cursor-default",
  );

  if (!onToggle) {
    return (
      <span className={pillClasses} style={pillStyle}>
        {dot}
        {platform.name}
      </span>
    );
  }

  return (
    <button
      type="button"
      aria-pressed={isActive}
      data-provider={platform.name}
      className={pillClasses}
      style={pillStyle}
      onClick={() => onToggle(isActive ? null : platform.name)}
    >
      {dot}
      {platform.name}
    </button>
  );
}

/**
 * Horizontal single-row marquee of streaming-platform filter pills. Purely
 * presentational: no data fetching, pure-CSS animation via the registry
 * Marquee (`animate-marquee`, paused on hover, static under reduced motion).
 */
export function PlatformMarquee({
  activeProvider = null,
  onSelectProvider,
  label,
  className,
}: PlatformMarqueeProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  // The registry Marquee aria-hides every copy after the first, but the
  // duplicated buttons inside those copies stay keyboard-focusable. Redirect
  // focus that lands on a hidden copy to the matching pill in the first copy.
  const handleFocusCapture = (event: FocusEvent<HTMLDivElement>) => {
    const target = event.target;
    if (!(target instanceof HTMLElement) || !containerRef.current) {
      return;
    }
    const pill = target.closest<HTMLElement>("button[data-provider]");
    if (!pill || !pill.closest('[aria-hidden="true"]')) {
      return;
    }
    const name = pill.dataset.provider;
    if (!name) {
      return;
    }
    const firstCopyPill = Array.from(
      containerRef.current.querySelectorAll<HTMLButtonElement>(
        "button[data-provider]",
      ),
    ).find(
      (button) =>
        button.dataset.provider === name &&
        !button.closest('[aria-hidden="true"]'),
    );
    firstCopyPill?.focus();
  };

  return (
    <div
      ref={containerRef}
      onFocusCapture={handleFocusCapture}
      className={cn("relative", className)}
    >
      {label ? (
        <p className="mb-2 px-2 text-xs font-medium text-muted-foreground">
          {label}
        </p>
      ) : null}
      <Marquee
        pauseOnHover
        repeat={3}
        className={cn(
          "[--duration:48s] [--gap:0.75rem]",
          // Fade the strip edges instead of hard-clipping. A mask keeps this
          // theme-agnostic (no assumption about the surface behind it).
          "[mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)]",
          "[-webkit-mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)]",
        )}
      >
        {PLATFORMS.map((platform) => (
          <PlatformPill
            key={platform.name}
            platform={platform}
            isActive={activeProvider === platform.name}
            onToggle={onSelectProvider}
          />
        ))}
      </Marquee>
    </div>
  );
}
