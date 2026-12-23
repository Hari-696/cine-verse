"use client";

import { useEffect, useRef, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "motion/react";
import { Menu, X, Globe, Compass, Bookmark, BarChart, Settings } from "lucide-react";
import { cn } from "@/lib/utils";
import ThemeSwitch from "./theme-switch";
import { SearchPalette } from "../SearchPalette";
import { LiquidGlassExpandableSidebar, type GlassNavGroup, type ExpandableGlassSidebarProps } from "./liquid-glass-expandable-sidebar";
import { AbhinayamLogo } from "../AbhinayamLogo";

const NAV_ITEMS = [
  { id: "globe", label: "Globe", href: "/", icon: Globe },
  { id: "browse", label: "Browse", href: "/browse", icon: Compass },
  { id: "watchlist", label: "Watchlist", href: "/watchlist", icon: Bookmark },
  { id: "analytics", label: "Analytics", href: "/analytics", icon: BarChart },
  { id: "settings", label: "Settings", href: "/settings", icon: Settings },
] as const;

interface FloatingGlassmorphicNavbarProps {
  /** Custom className for the navbar container */
  className?: string;
  /** Whether to show the sidebar trigger (three-lines menu button) */
  showSidebarTrigger?: boolean;
  /** Callback when sidebar trigger is clicked */
  onSidebarTriggerClick?: () => void;
  /** Whether the sidebar is currently open */
  sidebarOpen?: boolean;
  /** Account info for the sidebar */
  account?: ExpandableGlassSidebarProps["account"] | null;
  /** Callback when navigation occurs */
  onNavigate?: (href: string) => void;
}

export function FloatingGlassmorphicNavbar({
  className,
  showSidebarTrigger = true,
  onSidebarTriggerClick,
  sidebarOpen = false,
  account,
  onNavigate,
}: FloatingGlassmorphicNavbarProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [pillStyle, setPillStyle] = useState({ width: 0, left: 0, opacity: 0 });
  const navRef = useRef<HTMLDivElement>(null);

  // Track scroll for backdrop intensity
  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 10);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Calculate active pill position
  useEffect(() => {
    const activeItem = NAV_ITEMS.find((item) => {
      if (item.href === "/") return location.pathname === "/";
      return location.pathname.startsWith(item.href);
    });

    if (!activeItem || !navRef.current) {
      setPillStyle({ width: 0, left: 0, opacity: 0 });
      return;
    }

    const navRect = navRef.current.getBoundingClientRect();
    const activeLink = navRef.current.querySelector(`[data-nav-id="${activeItem.id}"]`) as HTMLElement;

    if (!activeLink) {
      setPillStyle({ width: 0, left: 0, opacity: 0 });
      return;
    }

    const linkRect = activeLink.getBoundingClientRect();
    setPillStyle({
      width: linkRect.width,
      left: linkRect.left - navRect.left,
      opacity: 1,
    });
  }, [location.pathname]);

  const handleNavClick = (href: string) => {
    // Let React Router handle navigation
    onNavigate?.(href);
    // Close mobile menu on navigation
    setMobileMenuOpen(false);
  };

  // Build sidebar groups matching the LiquidGlassExpandableSidebar types
  const sidebarGroups: GlassNavGroup[] = [
    {
      label: "Discover",
      items: [
        { id: "globe", label: "Globe", href: "/", icon: <Globe size={18} /> },
        {
          id: "browse",
          label: "Browse",
          href: "/browse",
          icon: <Compass size={18} />,
          children: [
            { id: "browse-movies", label: "Movies", href: "/browse", icon: <Globe size={14} /> },
            { id: "browse-series", label: "Series", href: "/browse", icon: <Compass size={14} /> },
            { id: "browse-anime", label: "Anime", href: "/browse", icon: <BarChart size={14} /> },
          ],
        },
      ],
    },
    {
      label: "Library",
      items: [
        { id: "watchlist", label: "Watchlist", href: "/watchlist", icon: <Bookmark size={18} /> },
        { id: "analytics", label: "Analytics", href: "/analytics", icon: <BarChart size={18} /> },
      ],
    },
  ];

  return (
    <>
      {/* Desktop Sidebar Trigger */}
      {showSidebarTrigger && !sidebarOpen && (
        <button
          type="button"
          className={cn(
            "fixed left-4 top-4 z-40 h-10 w-10 shrink-0 rounded-xl border border-border bg-card text-foreground transition-colors hover:bg-accent hover:text-accent-foreground",
            scrolled && "shadow-lg"
          )}
          aria-label="Open navigation"
          aria-expanded={sidebarOpen}
          onClick={onSidebarTriggerClick}
        >
          <Menu className="h-5 w-5" />
        </button>
      )}

      {/* Floating Glassmorphic Navbar */}
      <motion.header
        ref={navRef}
        initial={{ y: -100, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, ease: [0.25, 0.46, 0.45, 0.94] }}
        className={cn(
          "fixed top-0 left-1/2 z-40 w-full max-w-[1480px] -translate-x-1/2 px-4 sm:px-6 lg:px-8 pointer-events-none",
          className
        )}
        style={{ pointerEvents: "auto" }}
      >
        <div className="relative flex h-16 w-full items-center gap-3">
          {/* Glassmorphic Background */}
          <motion.div
            layout
            className={cn(
              "absolute inset-0 rounded-2xl bg-white/10 dark:bg-black/20 backdrop-blur-xl border border-white/10 dark:border-white/5",
              "shadow-[0_4px_24px_-2px_rgba(0,0,0,0.15)] dark:shadow-[0_4px_24px_-2px_rgba(0,0,0,0.4)]",
              "transition-all duration-300"
            )}
            style={{
              boxShadow: scrolled
                ? "0 8px 32px -4px rgba(0,0,0,0.2), 0 0 0 1px rgba(255,255,255,0.05) inset"
                : "0 4px 24px -2px rgba(0,0,0,0.15)",
            }}
          />

          {/* Subtle top highlight */}
          <div
            className="absolute inset-0 rounded-2xl bg-gradient-to-b from-white/5 via-transparent to-transparent dark:from-white/3 dark:via-transparent"
            aria-hidden="true"
          />

          {/* Morphing Pill Indicator */}
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              layout
              className="absolute top-1.5 left-1.5 h-[calc(100%-12px)] rounded-xl bg-primary/20 dark:bg-primary/30 shadow-[0_2px_8px_-2px_rgba(0,0,0,0.3)] dark:shadow-[0_2px_8px_-2px_rgba(0,0,0,0.5)] transition-all duration-500 ease-[0.25,0.46,0.45,0.94]"
              style={{
                width: pillStyle.width,
                left: pillStyle.left,
                opacity: pillStyle.opacity,
              }}
              transition={{ type: "spring", stiffness: 400, damping: 30, mass: 1.2 }}
            />
          </AnimatePresence>

          {/* Brand Logo */}
          <NavLink
            to="/"
            className="relative flex shrink-0 items-center z-10 pointer-events-auto"
            aria-label="Abhinayam home"
            onClick={() => handleNavClick("/")}
          >
            <AbhinayamLogo variant="icon" className="h-7 w-7" />
            <span className="hidden sm:block ml-2 font-semibold text-lg tracking-tight">
              Abhinayam
            </span>
          </NavLink>

          {/* Navigation Items */}
          <nav
            ref={navRef}
            className="relative flex-1 flex items-center justify-center gap-1 z-10 pointer-events-auto"
            aria-label="Main navigation"
            role="navigation"
          >
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.id}
                to={item.href}
                className={({ isActive }) =>
                  cn(
                    "relative flex h-10 items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-all duration-200",
                    "text-muted-foreground hover:text-foreground",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                    isActive && "text-foreground"
                  )
                }
                onClick={() => handleNavClick(item.href)}
                data-nav-id={item.id}
              >
                <item.icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            ))}
          </nav>

          {/* Search + Theme Switch + User */}
          <div className="relative flex items-center gap-3 shrink-0 z-10 pointer-events-auto">
            {/* Search */}
            <div className="hidden lg:block w-[280px]">
              <SearchPalette />
            </div>

            {/* Theme Switch */}
            <ThemeSwitch
              variant="menu"
              compact
              themes={["auto", "dark", "light"]}
              labels={["System", "Dark", "Light"]}
              cookie="cineverse-theme"
              attribute="data-theme"
              className="shrink-0"
            />

            {/* Mobile Menu Button */}
            <button
              type="button"
              className="button-ghost shrink-0 lg:hidden"
              aria-label={mobileMenuOpen ? "Close navigation" : "Open navigation"}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Menu Dropdown */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.3, ease: [0.25, 0.46, 0.45, 0.94] }}
              className="lg:hidden overflow-hidden bg-white/5 dark:bg-black/10 backdrop-blur-xl border-t border-white/10 dark:border-white/5 rounded-b-2xl"
            >
              <div className="px-4 py-4 space-y-2">
                {NAV_ITEMS.map((item) => (
                  <NavLink
                    key={item.id}
                    to={item.href}
                    className={({ isActive }) =>
                      cn(
                        "flex items-center gap-3 rounded-xl px-3 py-2.5 text-base font-medium transition-colors",
                        isActive
                          ? "bg-primary/20 text-primary"
                          : "text-muted-foreground hover:text-foreground hover:bg-white/5 dark:hover:bg-white/5"
                      )
                    }
                    onClick={() => handleNavClick(item.href)}
                  >
                    <item.icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </NavLink>
                ))}
                <div className="pt-2 border-t border-white/10 dark:border-white/5" />
                <div className="flex items-center gap-3 px-3 py-2">
                  <ThemeSwitch
                    variant="menu"
                    compact
                    themes={["auto", "dark", "light"]}
                    labels={["System", "Dark", "Light"]}
                    cookie="cineverse-theme"
                    attribute="data-theme"
                  />
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.header>

      {/* Floating Sidebar Overlay */}
      {sidebarOpen && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/30 backdrop-blur-sm"
            onClick={onSidebarTriggerClick}
            aria-hidden="true"
          />
          <aside className="fixed left-0 top-0 h-full z-50 w-[260px]">
            <LiquidGlassExpandableSidebar
              groups={sidebarGroups}
              activeId={location.pathname}
              brand="Abhinayam"
              expanded={true}
              onExpandedChange={() => onSidebarTriggerClick?.()}
              onNavigate={(item, event) => {
                event.preventDefault();
                navigate(item.href);
                onSidebarTriggerClick?.();
              }}
              {...(account ? { account } : {})}
            />
          </aside>
        </>
      )}
    </>
  );
}

export default FloatingGlassmorphicNavbar;