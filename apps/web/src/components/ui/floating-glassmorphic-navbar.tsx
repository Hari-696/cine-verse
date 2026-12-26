"use client";

import { useEffect, useRef, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "motion/react";
import { Menu, X, Globe, Compass, Bookmark, BarChart, Settings } from "lucide-react";
import { cn } from "@/lib/utils";
import ThemeSwitch from "./theme-switch";
import { SearchPalette } from "../SearchPalette";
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
  /** Callback when navigation occurs */
  onNavigate?: (href: string) => void;
  /** Callback to open the global command menu (Ctrl+K / ⌘K) */
  onOpenCommandMenu?: () => void;
}

export function FloatingGlassmorphicNavbar({
  className,
  showSidebarTrigger = false,
  onSidebarTriggerClick,
  sidebarOpen = false,
  onNavigate,
}: FloatingGlassmorphicNavbarProps) {
  const location = useLocation();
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

  return (
    <>
      {/* Floating Glassmorphic Navbar */}
      <motion.header
        ref={navRef}
        initial={{ y: -100, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, ease: [0.25, 0.46, 0.45, 0.94] }}
        className={cn(
          "fixed top-0 left-1/2 z-40 w-full max-w-[1480px] -translate-x-1/2 overflow-visible px-4 sm:px-6 lg:px-8",
          className
        )}
      >
        <div className="relative flex h-16 w-full items-center gap-3 overflow-visible">
          {/* Glassmorphic Background - NO layout prop to avoid creating containing block for popovers */}
          <div
            className={cn(
              "absolute inset-0 rounded-2xl border backdrop-blur-xl",
              "border-border bg-white/85 dark:border-white/10 dark:bg-black/45",
              scrolled
                ? "shadow-[0_8px_32px_-4px_rgba(15,23,42,0.16)] dark:shadow-[0_8px_32px_-4px_rgba(0,0,0,0.55)]"
                : "shadow-[0_4px_24px_-2px_rgba(15,23,42,0.10)] dark:shadow-[0_4px_24px_-2px_rgba(0,0,0,0.4)]",
              "transition-[background-color,border-color,box-shadow] duration-300"
            )}
          />

          {/* Subtle top highlight */}
          <div
            className="absolute inset-0 rounded-2xl bg-gradient-to-b from-white/60 via-transparent to-transparent dark:from-white/5 dark:via-transparent"
            aria-hidden="true"
          />

          {/* Morphing Pill Indicator */}
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              layout
              className="absolute top-1.5 left-1.5 h-[calc(100%-12px)] rounded-xl bg-primary/15 dark:bg-primary/30 shadow-[0_2px_8px_-2px_rgba(0,0,0,0.18)] dark:shadow-[0_2px_8px_-2px_rgba(0,0,0,0.5)] transition-[background-color,box-shadow] duration-500 ease-[0.25,0.46,0.45,0.94]"
              style={{
                width: pillStyle.width,
                left: pillStyle.left,
                opacity: pillStyle.opacity,
              }}
              transition={{ type: "spring", stiffness: 400, damping: 30, mass: 1.2 }}
            />
          </AnimatePresence>

          {/* Sidebar Trigger */}
          {showSidebarTrigger && !sidebarOpen && (
            <button
              type="button"
              className="relative z-10 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-card text-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
              aria-label="Open navigation"
              aria-expanded={sidebarOpen}
              onClick={onSidebarTriggerClick}
            >
              <Menu className="h-5 w-5" />
            </button>
          )}

          {/* Center group: Brand + Navigation flow left-to-right so the brand
              lockup and nav pills never collide, even at tablet-landscape
              widths where the search field is hidden. */}
          <div className="flex flex-1 items-center gap-3 min-w-0">
            {/* Brand Logo */}
            <NavLink
              to="/"
              className="relative flex min-h-11 shrink-0 items-center z-10 pointer-events-auto"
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
              className={cn(
                "flex items-center gap-1 z-10 pointer-events-auto min-w-0",
                // Desktop-only: on mobile the sidebar trigger + bottom dock
                // handle navigation so the brand and nav items never collide
                // on narrow viewports.
                "hidden lg:flex",
              )}
              aria-label="Main navigation"
              role="navigation"
            >
              <div className="flex items-center gap-1 min-w-0 overflow-hidden">
              {NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.id}
                  to={item.href}
                  className={({ isActive }) =>
                    cn(
                      "relative flex h-11 items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-colors duration-200",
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
              </div>
            </nav>
          </div>

          {/* Right group: Search + Theme Switch + Mobile Menu */}
          <div className="relative flex items-center gap-3 shrink-0 z-10 overflow-visible pointer-events-auto">
            {/* Search */}
            <div className="hidden lg:block w-[200px] xl:w-[280px]">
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
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground lg:hidden"
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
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
              className="lg:hidden overflow-visible bg-white/90 dark:bg-black/60 backdrop-blur-xl border-t border-border dark:border-white/10 rounded-b-2xl"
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
                          ? "bg-primary/10 text-primary dark:bg-primary/20"
                          : "text-muted-foreground hover:text-foreground hover:bg-accent dark:hover:bg-white/5"
                      )
                    }
                    onClick={() => handleNavClick(item.href)}
                  >
                    <item.icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </NavLink>
                ))}
                <div className="pt-2 border-t border-border dark:border-white/10" />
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
    </>
  );
}

export default FloatingGlassmorphicNavbar;