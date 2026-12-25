"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import {
  Search as SearchIconEl,
  Sparkles as SparklesIconEl,
} from "lucide-react";
import { cn } from "@/lib/utils";

/** Minimal accessible command palette primitive. */

interface CommandMenuProps {
  /** Whether the menu is open. Controlled by the parent. */
  open: boolean;
  /** Fired when the menu should close (Escape, outside click, or item select). */
  onClose: () => void;
  /** Fired whenever the input value changes (for debounced live search). */
  onQueryChange?: (query: string) => void;
  /** Show a subtle inline loading indicator in the search bar. */
  isLoading?: boolean;
  /** Result items to render. */
  items: CommandMenuItem[];
  /** Optional placeholder text for the search input. */
  placeholder?: string;
  /** Optional title rendered above the results list. */
  title?: string;
  /** Whether "Ask AI" row should be shown (only wire to a real endpoint). */
  showAskAI?: boolean;
}

export interface CommandMenuItem {
  id: string;
  label: string;
  description?: string;
  icon?: React.ReactNode;
  /** Whether this item is a navigation link (vs an action). */
  href?: string;
  /** Whether this item should be focused as the default (first match). */
  defaultFocus?: boolean;
  disabled?: boolean;
  onSelect?: () => void;
}

/** Debounced command input value, kept in sync via the parent's onQueryChange. */
export interface UseCommandShortcut {
  /** Whether the command menu shortcut (Ctrl+K / ⌘K) is currently pressed. */
  active: boolean;
  /** Manually open the menu. */
  open: () => void;
  /** Manually close the menu. */
  close: () => void;
}

/**
 * Fuzzy subsequence scoring: returns a rank (lower = better match) when every
 * character of `query` appears in order within `text`. Case-insensitive.
 * Consecutive matches score higher; matches at word boundaries score higher.
 */
export function fuzzyScore(query: string, text: string): number | null {
  const q = query.toLowerCase();
  const t = text.toLowerCase();
  if (!q) return null;
  let qi = 0;
  let score = 0;
  let prevIndex = -1;
  for (let ti = 0; ti < t.length && qi < q.length; ti++) {
    if (t[ti] === q[qi]) {
      // Consecutive match bonus.
      if (prevIndex === ti - 1) score += 2;
      // Word-boundary bonus (start of string or after a space/dash).
      if (ti === 0 || t[ti - 1] === " " || t[ti - 1] === "-" || t[ti - 1] === "/")
        score += 3;
      // Penalty for how far we had to scan.
      score -= ti - prevIndex - 1;
      prevIndex = ti;
      qi++;
    }
  }
  return qi === q.length ? score : null;
}

/** Render matched characters of `text` highlighted where `query` matches. */
export function highlightMatch(query: string, text: string): React.ReactNode {
  const q = query.toLowerCase();
  const t = text.toLowerCase();
  if (!q) return text;
  const parts: React.ReactNode[] = [];
  let qi = 0;
  let last = 0;
  for (let ti = 0; ti < t.length && qi < q.length; ti++) {
    if (t[ti] === q[qi]) {
      if (last < ti) parts.push(text.slice(last, ti));
      parts.push(
        <span key={ti} className="font-bold underline decoration-accent decoration-2">
          {text[ti]}
        </span>,
      );
      last = ti + 1;
      qi++;
    }
  }
  if (last < t.length) parts.push(text.slice(last));
  return parts;
}

function SearchIcon({ className }: { className?: string }) {
  return (
    <span className={cn("shrink-0 text-muted-foreground", className)} aria-hidden="true">
      <SearchIconEl className="h-4 w-4" />
    </span>
  );
}

function SparklesIcon({ className }: { className?: string }) {
  return (
    <span className={cn("shrink-0 text-muted-foreground", className)} aria-hidden="true">
      <SparklesIconEl className="h-4 w-4" />
    </span>
  );
}

/** Single keycap for keyboard shortcuts. */
export function Kbd({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        "inline-flex items-center rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-foreground shadow-sm",
        className,
      )}
    >
      {children}
    </kbd>
  );
}

/** Hook exposing the Ctrl+K / ⌘K shortcut state and open/close helpers. */
export function useCommandShortcut({
  onToggle,
}: {
  /** Fired when the user presses Ctrl+K / ⌘K. */
  onToggle: () => void;
}): { active: boolean } {
  const [active, setActive] = useState(false);
  const [ctrlMeta, setCtrlMeta] = useState(false);

  const handleKeyDown = useCallback((event: KeyboardEvent) => {
    if (event.key === "Meta" || event.key === "Control") setCtrlMeta(true);
    if ((event.key === "k" || event.key === "K") && ctrlMeta) {
      event.preventDefault();
      onToggle();
      // Reset after the press is handled so the next Ctrl+K works.
      setActive(true);
      setTimeout(() => setActive(false), 100);
    }
  }, [ctrlMeta, onToggle]);

  const handleKeyUp = useCallback((event: KeyboardEvent) => {
    if (event.key === "Meta" || event.key === "Control") setCtrlMeta(false);
  }, []);

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [handleKeyDown, handleKeyUp]);

  return { active };
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const handler = () => setReduced(media.matches);
    media.addEventListener("change", handler);
    return () => media.removeEventListener("change", handler);
  }, []);
  return reduced;
}

export function CommandMenu({
  open,
  onClose,
  onQueryChange,
  isLoading = false,
  items = [],
  placeholder = "Search movies, series, anime…",
  title,
  showAskAI = false,
}: CommandMenuProps) {
  const reduced = useReducedMotion();
  const [query, setQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => {
    if (!query) return items.slice();
    return items
      .map((item) => {
        const labelScore = fuzzyScore(query, item.label);
        const descScore = item.description ? fuzzyScore(query, item.description) : null;
        const score = labelScore ?? descScore ?? null;
        return score === null ? null : { item, score };
      })
      .filter((entry): entry is { item: CommandMenuItem; score: number } => entry !== null)
      .sort((a, b) => b.score - a.score || a.item.label.localeCompare(b.item.label))
      .map((entry) => entry.item);
  }, [query, items]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        onClose();
      }
    }
    if (open) document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open, onClose]);

  const handleInputChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const value = event.target.value;
      setQuery(value);
      onQueryChange?.(value);
    },
    [onQueryChange],
  );

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLInputElement>) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (!filtered.length) return;
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setHighlightedIndex((prev) => Math.min(prev + 1, filtered.length - 1));
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setHighlightedIndex((prev) => Math.max(prev - 1, 0));
        return;
      }
      if (event.key === "Home") {
        event.preventDefault();
        setHighlightedIndex(0);
        return;
      }
      if (event.key === "Enter") {
        event.preventDefault();
        const selected = filtered[highlightedIndex];
        if (selected) {
          selected.onSelect?.();
          onClose();
        }
        return;
      }
    },
    [filtered, highlightedIndex, onClose],
  );

  const handleItemSelect = useCallback(
    (item: CommandMenuItem) => {
      setHighlightedIndex(filtered.indexOf(item));
      item.onSelect?.();
      onClose();
    },
    [filtered, onClose],
  );

  if (!open) return null;

  const defaultItem = filtered.find((item) => item.defaultFocus);
  const activeIndex =
    defaultItem ? filtered.indexOf(defaultItem) : Math.max(0, highlightedIndex);

  const isMac = typeof navigator !== "undefined" && /Mac|iPad|iPhone/.test(navigator.platform);
  const modifier = isMac ? "⌘" : "Ctrl";

  return createPortal(
    <div
      ref={menuRef}
      className="fixed inset-0 z-[1001] flex items-center justify-center pointer-events-none"
      onKeyDown={handleKeyDown}
      role="dialog"
      aria-modal="true"
      aria-label="Command menu"
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-sm transition-opacity"
        aria-hidden="true"
      />
      {/* Menu panel */}
      <div
        className={cn(
          "relative z-10 w-full max-w-md mx-4 pointer-events-auto",
          "rounded-2xl border border-border bg-card shadow-2xl",
          "dark:border-zinc-800 dark:bg-zinc-950",
          reduced ? "" : "animate-in fade-in zoom-in duration-200",
        )}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border/50 dark:border-zinc-800/50">
          <div className="flex items-center gap-2">
            <SparklesIcon />
            <span className="text-sm font-semibold text-foreground">{title ?? "Command"}</span>
          </div>
          <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
            {modifier}K
          </span>
        </div>

        {/* Search bar */}
        <div className="px-4 py-3">
          <div className="relative">
            <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={handleInputChange}
              onKeyDown={handleKeyDown}
              placeholder={placeholder}
              autoComplete="off"
              autoFocus
              spellCheck={false}
              className={cn(
                "w-full h-10 pl-10 pr-4 rounded-lg border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground/60",
                "focus:outline-none focus:ring-1 focus:ring-ring focus:border-ring",
                "dark:border-zinc-700 dark:bg-zinc-950/80 dark:text-zinc-50 dark:placeholder:text-zinc-400/60",
                isLoading ? "pr-12" : "pr-4",
              )}
            />
            {isLoading && (
              <span className="absolute right-3 top-1/2 -translate-y-1/2 flex h-3 w-3 items-center justify-center">
                <svg
                  className="animate-spin h-full w-full text-accent"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M21 12a9 9 0 11-18 0 9 9 0 0118 0Z" />
                  <path d="M21 12v3M3 12v3M12 21v3M12 3v3" />
                </svg>
              </span>
            )}
          </div>
        </div>

        {/* Results list */}
        <div
          className="max-h-[64vh] overflow-y-auto [&::-webkit-scrollbar]:hidden [scrollbar-width:none]"
        >
          {title && (
            <p className="px-4 py-2 text-[10px] uppercase tracking-wider text-muted-foreground">
              {title}
            </p>
          )}
          {filtered.length === 0 ? (
            <div className="px-4 py-4 text-center">
              <p className="text-sm text-muted-foreground">No results</p>
            </div>
          ) : (
            <div role="listbox">
              {filtered.map((item, index) => {
                const isActive = index === activeIndex;
                const showHighlight = query.trim().length > 0;
                return (
                  <div
                    key={item.id}
                    role="option"
                    aria-selected={isActive}
                    tabIndex={-1}
                    onClick={(event) => {
                      event.preventDefault();
                      handleItemSelect(item);
                    }}
                    onMouseMove={() => setHighlightedIndex(index)}
                    className={cn(
                      "flex items-center gap-3 px-4 py-3 text-sm transition-colors cursor-default select-none",
                      "outline-none focus-visible:ring-1 focus-visible:ring-ring",
                      isActive
                        ? "bg-accent text-accent-foreground"
                        : "text-muted-foreground hover:bg-accent/50 hover:text-foreground",
                      "dark:text-zinc-400 dark:hover:bg-zinc-900/50 dark:text-zinc-300",
                    )}
                  >
                    {item.icon && (
                      <span className="shrink-0 text-muted-foreground/60 dark:text-zinc-500">
                        {item.icon}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={cn(
                            "truncate font-medium",
                            isActive ? "text-accent-foreground dark:text-accent-bright" : "text-foreground",
                          )}
                        >
                          {showHighlight ? highlightMatch(query, item.label) : item.label}
                        </span>
                        {item.href && (
                          <Kbd className="shrink-0 opacity-50">→</Kbd>
                        )}
                      </div>
                      {item.description && (
                        <p className="truncate text-[11px] text-muted-foreground/80 mt-0.5">
                          {showHighlight ? highlightMatch(query, item.description) : item.description}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
              {showAskAI && (
                <div className="px-4 py-3 border-t border-border/50 dark:border-zinc-800/50">
                  <div className="flex items-center gap-3 rounded-lg bg-muted/50 dark:bg-zinc-900/50 px-3 py-2 text-sm text-muted-foreground cursor-default">
                    <SparklesIcon />
                    <span className="truncate">Ask AI</span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer shortcut hint */}
        <div className="px-4 py-2 border-t border-border/50 dark:border-zinc-800/50">
          <div className="flex items-center justify-between gap-2 text-[10px] text-muted-foreground/70">
            <span>{modifier}K</span>
            <span>Open</span>
            <Kbd>↑↓</Kbd>
            <span>Navigate</span>
            <Kbd>Enter</Kbd>
            <span>Select</span>
            <Kbd>Esc</Kbd>
            <span>Close</span>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export default CommandMenu;
