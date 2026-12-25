"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  parseMediaSearchResponse,
  type MediaSummaryDTO,
} from "@cine-verse/contracts";
import { edgeGet } from "@/lib/edge";
import { formatMediaTypeLabel } from "@/lib/format";
import { CommandMenu, type CommandMenuItem } from "@/components/ui/command-menu";
import { useTheme } from "@/lib/theme";

const NAV_ITEMS: { id: string; label: string; href: string; icon: React.ReactNode }[] = [
  { id: "globe", label: "Globe", href: "/", icon: null },
  { id: "browse", label: "Browse", href: "/browse", icon: null },
  { id: "watchlist", label: "Watchlist", href: "/watchlist", icon: null },
  { id: "analytics", label: "Analytics", href: "/analytics", icon: null },
  { id: "settings", label: "Settings", href: "/settings", icon: null },
];

interface GlobalCommandMenuProps {
  open: boolean;
  onClose: () => void;
  onQueryChange?: (query: string) => void;
}

/**
 * Global command menu mounted once in AppShell. Toggled with Ctrl+K / ⌘K.
 * Populates live media search results (via media-search Edge Function),
 * navigation links, and theme toggle action.
 */
export function GlobalCommandMenu({
  open,
  onClose,
  onQueryChange,
}: GlobalCommandMenuProps) {
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();

  const [mediaQuery, setMediaQuery] = useState("");
  const [mediaItems, setMediaItems] = useState<MediaSummaryDTO[]>([]);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const mediaSearchRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Build the full item list once; media results are injected below.
  const baseItems = useMemo<CommandMenuItem[]>(() => [
    ...NAV_ITEMS.map((item) => ({
      id: `nav:${item.id}`,
      label: item.label,
      description: "Navigate",
      href: item.href,
      icon: item.icon,
      defaultFocus: item.id === "globe",
      onSelect: () => {
        navigate(item.href, { replace: location.pathname === item.href });
      },
    })),
    {
      id: "action:theme",
      label: theme === "dark" ? "Switch to Light Theme" : "Switch to Dark Theme",
      description: "Toggle appearance",
      icon: null,
      onSelect: () => {
        toggleTheme();
      },
    },
  ], [navigate, location.pathname, theme, toggleTheme]);

  // Debounced live media search via media-search Edge Function.
  useEffect(() => {
    if (mediaSearchRef.current) clearTimeout(mediaSearchRef.current);

    const trimmed = mediaQuery.trim();
    if (!trimmed || trimmed.length < 2) {
      // Defer state clearing to avoid cascading renders on prop change.
      mediaSearchRef.current = setTimeout(() => {
        setMediaItems([]);
        setMediaError(null);
      }, 0);
      return;
    }
    mediaSearchRef.current = setTimeout(async () => {
      try {
        const body = await edgeGet<unknown>("media-search", {
          q: trimmed,
          page: 1,
        });
        const parsed = parseMediaSearchResponse(body);
        setMediaItems(parsed.items ?? []);
        setMediaError(null);
      } catch (error) {
        console.error("media-search failed", error);
        setMediaItems([]);
        setMediaError(
          error instanceof Error ? error.message : "Search unavailable.",
        );
      }
    }, 250);
    return () => {
      if (mediaSearchRef.current) clearTimeout(mediaSearchRef.current);
    };
  }, [mediaQuery]);

  const items = useMemo<CommandMenuItem[]>(() => {
    const mediaResults: CommandMenuItem[] = mediaItems.map((item) => ({
      id: `media:${item.id}`,
      label: item.title,
      description: formatMediaTypeLabel(
        item.kind,
        item.is_anime_movie,
        item.originCountries,
        item.originalLanguage,
      ) + (item.year ? ` · ${item.year}` : ""),
      icon: null,
      href: `/media/${item.id}`,
      onSelect: () => {
        navigate(`/media/${item.id}`, { replace: false });
      },
    }));
    return [...mediaResults, ...baseItems];
  }, [mediaItems, baseItems]);

  const handleQueryChange = useCallback(
    (query: string) => {
      setMediaQuery(query);
      onQueryChange?.(query);
    },
    [onQueryChange],
  );

  const isLoading = mediaQuery.trim().length >= 2 && !mediaItems.length && !mediaError;

  return (
    <CommandMenu
      open={open}
      onClose={onClose}
      onQueryChange={handleQueryChange}
      isLoading={isLoading}
      items={items}
      placeholder="Search movies, series, anime…"
      title="Command"
      showAskAI={false}
    />
  );
}

export default GlobalCommandMenu;
