"use client";

import { useMemo, useState, useEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { ChevronRight, Home, Film, Tv, Sparkles, Bookmark, BarChart, Settings, Search } from "lucide-react";
import { cn } from "@/lib/utils";

interface BreadcrumbItem {
  label: string;
  href: string;
  icon?: React.ReactNode;
}

interface MotionBreadcrumbProps {
  /** Custom className for the breadcrumb container */
  className?: string;
  /** Additional breadcrumb items to append (e.g., dynamic title) */
  items?: BreadcrumbItem[];
  /** Maximum number of visible items before collapsing */
  maxVisibleItems?: number;
  /** Whether to show the home icon */
  showHomeIcon?: boolean;
  /** Separator component */
  separator?: React.ReactNode;
  /** Click handler for breadcrumb items */
  onItemClick?: (href: string, label: string) => void;
}

// Ellipsis popover for collapsed breadcrumb items
interface BreadcrumbEllipsisProps {
  items: BreadcrumbItem[];
  separator: React.ReactNode;
  onItemClick: (href: string, label: string) => void;
  currentPathname: string;
  prefersReducedMotion: boolean;
}

/** Returns static (no-animation) motion props when prefers-reduced-motion is
 * on, otherwise `undefined` so the explicit animate props on each component
 * take effect. Spread last so reduced-motion overrides win. */
function motionDisabled(prefersReducedMotion: boolean) {
  return prefersReducedMotion
    ? { initial: false, animate: false, exit: false, transition: undefined }
    : undefined;
}

function BreadcrumbEllipsis({ items, separator, onItemClick, currentPathname, prefersReducedMotion }: BreadcrumbEllipsisProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        triggerRef.current &&
        !triggerRef.current.contains(event.target as Node) &&
        contentRef.current &&
        !contentRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }

    if (open) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  const handleItemClick = (href: string, label: string) => {
    if (onItemClick) {
      onItemClick(href, label);
    }
  };

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        className={cn(
          "flex items-center gap-1 px-2 py-1.5 rounded-lg",
          "text-muted-foreground hover:text-foreground hover:bg-accent/50",
          "transition-colors duration-150",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
        )}
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={`${items.length} more breadcrumb items`}
      >
        <span className="text-muted-foreground/60">{separator}</span>
        <span className="text-foreground font-medium">…</span>
        <span className="text-muted-foreground/60">{items.length}</span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            ref={contentRef}
            {...motionDisabled(prefersReducedMotion)}
            initial={{ opacity: 0, y: -8, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 400, damping: 30 }}
            className="absolute right-0 top-full z-50 mt-1.5 min-w-[180px] max-w-[280px] rounded-xl bg-popover border border-border shadow-lg overflow-hidden"
            role="listbox"
          >
            <div className="py-1">
              {items.map((item, index) => (
                <motion.div
                  key={`${item.href}-${index}`}
                  {...motionDisabled(prefersReducedMotion)}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 10 }}
                  transition={{ delay: index * 0.03 }}
                >
                  {item.href === currentPathname || (item.href !== "/" && currentPathname.startsWith(item.href + "/")) ? (
                    <div
                      className="flex items-center gap-2 px-3 py-2 text-sm text-foreground font-medium bg-accent/50 cursor-default"
                      role="option"
                      aria-selected="true"
                    >
                      {item.icon && <span className="text-muted-foreground/80" aria-hidden="true">{item.icon}</span>}
                      <span className="truncate">{item.label}</span>
                    </div>
                  ) : (
                    <Link
                      to={item.href}
                      className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-accent/50 transition-colors"
                      role="option"
                      onClick={() => {
                        handleItemClick(item.href, item.label);
                        setOpen(false);
                      }}
                    >
                      {item.icon && <span className="text-muted-foreground/60" aria-hidden="true">{item.icon}</span>}
                      <span className="truncate">{item.label}</span>
                    </Link>
                  )}
                </motion.div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function MotionBreadcrumb({
  className,
  items = [],
  maxVisibleItems = 4,
  showHomeIcon = true,
  separator = <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/60" />,
  onItemClick,
}: MotionBreadcrumbProps) {
  const location = useLocation();
  const prefersReducedMotion = useReducedMotion() ?? false;

  const breadcrumbItems = useMemo(() => {
    const pathItems: BreadcrumbItem[] = [];
    const pathname = location.pathname;

    // Always start with home
    if (showHomeIcon) {
      pathItems.push({
        label: "Home",
        href: "/",
        icon: <Home className="h-3.5 w-3.5" />,
      });
    }

    // Parse the pathname
    const segments = pathname.split("/").filter(Boolean);

    if (segments.length === 0) {
      // Root path - just home
      return pathItems;
    }

    // Handle known routes
    if (segments[0] === "browse") {
      pathItems.push({
        label: "Browse",
        href: "/browse",
        icon: <Search className="h-3.5 w-3.5" />,
      });

      // Check for category sub-routes like /browse/movies, /browse/series, /browse/anime
      if (segments[1]) {
        const categoryLabels: Record<string, { label: string; icon: React.ReactNode }> = {
          movies: { label: "Movies", icon: <Film className="h-3.5 w-3.5" /> },
          series: { label: "Series", icon: <Tv className="h-3.5 w-3.5" /> },
          anime: { label: "Anime", icon: <Sparkles className="h-3.5 w-3.5" /> },
        };
        const category = categoryLabels[segments[1]];
        if (category) {
          pathItems.push({
            label: category.label,
            href: `/browse/${segments[1]}`,
            icon: category.icon,
          });
        }
      }
    } else if (segments[0] === "watchlist") {
      pathItems.push({
        label: "Watchlist",
        href: "/watchlist",
        icon: <Bookmark className="h-3.5 w-3.5" />,
      });
    } else if (segments[0] === "analytics") {
      pathItems.push({
        label: "Analytics",
        href: "/analytics",
        icon: <BarChart className="h-3.5 w-3.5" />,
      });
    } else if (segments[0] === "settings") {
      pathItems.push({
        label: "Settings",
        href: "/settings",
        icon: <Settings className="h-3.5 w-3.5" />,
      });
    } else if (segments[0] === "media" || segments[0] === "title") {
      pathItems.push({
        label: "Browse",
        href: "/browse",
        icon: <Search className="h-3.5 w-3.5" />,
      });

      // For media/detail pages, we don't know the exact title from the URL alone
      // The additional items prop will provide the dynamic title
    }

    // Append any additional dynamic items (like the media title)
    pathItems.push(...items);

    // Collapse consecutive duplicate segments (e.g. a route-derived crumb that
    // was also passed via `items`) so labels never repeat back-to-back.
    return pathItems.filter((item, index, all) => {
      const previous = index > 0 ? all[index - 1] : undefined;
      if (!previous) return true;
      return previous.label.trim().toLowerCase() !== item.label.trim().toLowerCase();
    });
  }, [location.pathname, items, showHomeIcon]);

  // Determine visible items and collapsed items
  const visibleItems = breadcrumbItems.slice(0, maxVisibleItems);
  const collapsedItems = breadcrumbItems.slice(maxVisibleItems);
  const hasCollapsed = collapsedItems.length > 0;

  return (
    <nav
      className={cn(
        "inline-flex w-fit max-w-full items-center gap-1.5 px-3 py-2 text-sm",
        "bg-card/50 backdrop-blur-sm border border-border/50 rounded-xl",
        "transition-[background-color,border-color,box-shadow,color] duration-300",
        className
      )}
      aria-label="Breadcrumb"
      role="navigation"
    >
      <AnimatePresence mode="popLayout">
        {visibleItems.map((item, index) => {
          // Check if this is the current page - match exact href or prefix for parent routes
          const isCurrentPage = item.href === location.pathname;
          const isParentRoute = item.href !== "/" && location.pathname.startsWith(item.href + "/");
          
          return (
            <motion.span
              key={`${item.href}-${index}`}
              {...motionDisabled(prefersReducedMotion)}
              initial={{ opacity: 0, x: -10, scale: 0.9 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 10, scale: 0.9 }}
              transition={{ type: "spring", stiffness: 400, damping: 30, delay: index * 0.05 }}
              layout
              className="flex items-center gap-1.5"
            >
              {index > 0 && (
                <motion.span
                  {...motionDisabled(prefersReducedMotion)}
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.8 }}
                  transition={{ duration: 0.15 }}
                  className="flex items-center text-muted-foreground/60"
                >
                  {separator}
                </motion.span>
              )}

              {isCurrentPage ? (
                // Current/active item - not clickable, aria-current="page"
                <span
                  className={cn(
                    "flex items-center gap-1.5 px-2 py-1.5 rounded-lg",
                    "text-foreground font-medium",
                    "cursor-default select-none"
                  )}
                  aria-current="page"
                >
                  {item.icon && <span className="text-muted-foreground/80" aria-hidden="true">{item.icon}</span>}
                  <span className="truncate max-w-[200px]">{item.label}</span>
                </span>
              ) : (
                // Clickable breadcrumb item (including parent routes)
                <Link
                  to={item.href}
                  className={cn(
                    "flex items-center gap-1.5 px-2 py-1.5 rounded-lg",
                    isParentRoute ? "text-foreground font-medium" : "text-muted-foreground hover:text-foreground hover:bg-accent/50",
                    "transition-colors duration-150 ease-out",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
                  )}
                  aria-current={isParentRoute ? "location" : undefined}
                  onClick={(e) => {
                    if (onItemClick) {
                      e.preventDefault();
                      onItemClick(item.href, item.label);
                    }
                  }}
                >
                  {item.icon && <span className="text-muted-foreground/60" aria-hidden="true">{item.icon}</span>}
                  <span className="truncate max-w-[200px]">{item.label}</span>
                </Link>
              )}
            </motion.span>
          );
        })}
      </AnimatePresence>

      {/* Collapsed items indicator */}
      {hasCollapsed && (
        <motion.span
          {...motionDisabled(prefersReducedMotion)}
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.8 }}
          transition={{ duration: 0.15 }}
          className="relative flex items-center"
        >
          <span className="flex items-center text-muted-foreground/60">{separator}</span>

          <BreadcrumbEllipsis
            items={collapsedItems}
            separator={separator}
            onItemClick={onItemClick ?? (() => {})}
            currentPathname={location.pathname}
            prefersReducedMotion={prefersReducedMotion}
          />
        </motion.span>
      )}
    </nav>
  );
}

export default MotionBreadcrumb;