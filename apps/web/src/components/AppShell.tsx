import { useEffect, useState } from "react";
import { NavLink, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useProfile } from "../hooks/useProfile";
import { useUiPreferences } from "../store/ui";
import { useTheme } from "../lib/theme";
import { ThemeProvider } from "../lib/theme";
import { useAuth } from "../hooks/useAuth";
import { AbhinayamLogo } from "./AbhinayamLogo";
import { AttributionFooter } from "./AttributionFooter";
import { LoadingScreen } from "./LoadingScreen";
import { SearchPalette } from "./SearchPalette";
import { LiquidGlassExpandableSidebar } from "./ui/liquid-glass-expandable-sidebar";
import ThemeSwitch from "./ui/theme-switch";
import { BarChart, Bookmark, Compass, Film, Globe, Menu, Sparkles, Tv } from "lucide-react";

const sidebarGroups = [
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
          { id: "browse-movies", label: "Movies", href: "/browse", icon: <Film size={14} /> },
          { id: "browse-series", label: "Series", href: "/browse", icon: <Tv size={14} /> },
          { id: "browse-anime", label: "Anime", href: "/browse", icon: <Sparkles size={14} /> },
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

const PUBLIC_ROUTES = new Set(["/", "/onboarding", "/browse", "/analytics"]);
const isMediaRoute = (pathname: string) => pathname.startsWith("/media/") || pathname.startsWith("/title/");

export function AppShell() {
  const profile = useProfile();
  const { session } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const mobileOpen = useUiPreferences((state) => state.mobileNavigationOpen);
  const setMobileOpen = useUiPreferences((state) => state.setMobileNavigationOpen);
  const { setTheme } = useTheme();

  const isPublicRoute = PUBLIC_ROUTES.has(location.pathname) || isMediaRoute(location.pathname);

  const showSidebar = location.pathname !== "/auth" && location.pathname !== "/onboarding";
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Close the floating sidebar on Escape while it is open.
  useEffect(() => {
    if (!sidebarOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSidebarOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [sidebarOpen]);

  if (profile.isLoading) return <LoadingScreen />;
  if (!isPublicRoute && (!profile.data || !profile.data.onboardingCompletedAt)) {
    return <Navigate to="/onboarding" replace state={{ from: location.pathname }} />;
  }

  const isAnon = session?.user?.is_anonymous === true;
  const account =
    !isAnon && profile.data
      ? {
          id: session!.user.id,
          name: profile.data.displayName ?? "User",
          detail: profile.data.country ?? "Member",
          initials: (profile.data.displayName ?? "U")
            .split(" ")
            .map((n) => n[0])
            .join("")
            .toUpperCase()
            .slice(0, 2),
          href: "/watchlist",
        }
      : {
          id: "sign-in",
          name: "Sign In",
          detail: "Browsing anonymously",
          initials: "SI",
          href: "/auth",
        };

  return (
    <ThemeProvider>
      <div className="app-background w-full max-w-full transition-colors duration-200">
        {/* Desktop left rail: fixed, z-index below modals (z-30), starts collapsed */}
        {showSidebar && (
          <>
            {/* Three-lines trigger button (replaces the persistent icon rail). */}
            {!sidebarOpen && (
              <button
                type="button"
                className="fixed left-4 top-4 z-40 h-10 w-10 shrink-0 rounded-xl border border-border bg-card text-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
                aria-label="Open navigation"
                aria-expanded={sidebarOpen}
                onClick={() => setSidebarOpen(true)}
              >
                <Menu className="h-5 w-5" />
              </button>
            )}

            {/* Floating left overlay when open, with click-away backdrop. */}
            {sidebarOpen && (
              <>
                <div
                  className="fixed inset-0 z-40 bg-black/30 backdrop-blur-sm"
                  onClick={() => setSidebarOpen(false)}
                  aria-hidden="true"
                />
                <aside className="fixed left-0 top-0 h-full z-50 w-[260px]">
                  <LiquidGlassExpandableSidebar
                    groups={sidebarGroups}
                    activeId={location.pathname}
                    brand="Abhinayam"
                    expanded={true}
                    onExpandedChange={setSidebarOpen}
                    onNavigate={(item, event) => {
                      event.preventDefault();
                      navigate(item.href);
                      setSidebarOpen(false);
                    }}
                    account={account}
                  />
                </aside>
              </>
            )}
          </>
        )}

        {location.pathname !== "/" && (
          <header className="sticky top-0 z-40 w-full max-w-full border-b border-border bg-[var(--glass-bg)] backdrop-blur-md">
            <div className="mx-auto flex h-[72px] w-full min-w-0 max-w-[1480px] items-center gap-3 px-4 sm:gap-6 sm:px-6 lg:px-8">
              <NavLink to="/" className="flex shrink-0 items-center" aria-label="Abhinayam home">
                <span className="min-[420px]:hidden">
                  <AbhinayamLogo variant="icon" className="h-8 w-8" />
                </span>
                <span className="hidden min-[420px]:block">
                  <AbhinayamLogo variant="full" className="h-7 w-auto" />
                </span>
              </NavLink>

              <nav className="hidden min-w-0 items-center gap-1 md:flex" aria-label="Main navigation">
                <NavLink
                  to="/watchlist"
                  className={({ isActive }) => `rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
                >
                  Watchlist
                </NavLink>
                <NavLink
                  to="/browse"
                  className={({ isActive }) => `rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
                >
                  Browse
                </NavLink>
                <NavLink
                  to="/settings"
                  className={({ isActive }) => `rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
                >
                  Settings
                </NavLink>
              </nav>

              <ThemeSwitch
                variant="menu"
                compact
                themes={["auto", "dark", "light"]}
                labels={["System", "Dark", "Light"]}
                cookie="cineverse-theme"
                attribute="data-theme"
                onThemeChange={(detail: { theme: string; cookie: string; scheme: "light" | "dark" }) => {
                  const nextTheme = detail.theme !== "auto"
                    ? (detail.theme as "light" | "dark")
                    : (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
                  setTheme(nextTheme);
                  // Dispatch sb-theme-change so the ThemeSwitch's internal state stays in sync
                  // with the AppShell's theme system (localStorage + dark class).
                  window.dispatchEvent(new CustomEvent("sb-theme-change", {
                    detail: { theme: nextTheme, cookie: "cineverse-theme", scheme: nextTheme },
                  }));
                }}
                className="shrink-0"
              />

              <div className="min-w-0 max-w-full flex-1 md:ml-4">
                <SearchPalette />
              </div>

              <button
                className="button-ghost shrink-0 md:hidden"
                aria-label="Toggle navigation"
                aria-expanded={mobileOpen}
                onClick={() => setMobileOpen(!mobileOpen)}
              >
                <span className="text-xl">{mobileOpen ? "×" : "☰"}</span>
              </button>
              <div className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full border border-accent/30 bg-accent/10 text-xs font-bold text-accent-bright sm:flex">
                {(profile.data?.displayName || "CV").slice(0, 2).toUpperCase()}
              </div>
            </div>
            {mobileOpen && (
              <nav className="border-t border-border px-4 py-3 md:hidden" aria-label="Mobile navigation">
                <div className="mx-auto flex w-full min-w-0 max-w-[1480px] gap-2">
                  <NavLink
                    to="/watchlist"
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) => `flex-1 rounded-lg px-3 py-2.5 text-center text-sm font-semibold ${isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
                  >
                    Watchlist
                  </NavLink>
                  <NavLink
                    to="/browse"
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) => `flex-1 rounded-lg px-3 py-2.5 text-center text-sm font-semibold ${isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
                  >
                    Browse
                  </NavLink>
                  <NavLink
                    to="/settings"
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) => `flex-1 rounded-lg px-3 py-2.5 text-center text-sm font-semibold ${isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
                  >
                    Settings
                  </NavLink>
                </div>
              </nav>
            )}
          </header>
        )}

        {profile.error && !isPublicRoute ? (
          <main className="mx-auto max-w-xl px-4 py-20">
            <div className="panel p-8 text-center">
              <h1 className="text-xl font-bold">We couldn’t load your profile</h1>
              <p className="mt-2 text-sm text-muted-foreground">{profile.error.message}</p>
              <button className="button-primary mt-5" onClick={() => void profile.refetch()}>Try again</button>
            </div>
          </main>
        ) : (
          <main className={`mx-auto min-h-[calc(100vh-170px)] w-full min-w-0 max-w-[1480px] overflow-x-clip px-4 py-7 sm:px-6 sm:py-10 lg:px-8`}>
            <Outlet />
          </main>
        )}
        <AttributionFooter />
      </div>
    </ThemeProvider>
  );
}
