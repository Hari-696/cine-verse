import { useEffect, useState } from "react";
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useProfile } from "../hooks/useProfile";
import { ThemeProvider } from "../lib/theme";
import { useAuth } from "../hooks/useAuth";
import { AttributionFooter } from "./AttributionFooter";
import { LoadingScreen } from "./LoadingScreen";
import { AbhinayamLogo } from "./AbhinayamLogo";
import { FloatingGlassmorphicNavbar } from "./ui/floating-glassmorphic-navbar";
import { LiquidGlassExpandableSidebar } from "./ui/liquid-glass-expandable-sidebar";
import ThemeSwitch from "./ui/theme-switch";
import { Globe, Compass, Film, Tv, Sparkles, Bookmark, BarChart } from "lucide-react";
import { GlobalCommandMenu } from "./search/GlobalCommandMenu";
import { useCommandShortcut } from "./ui/command-menu";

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
const PERSONAL_ROUTES = new Set(["/watchlist", "/settings"]);
const isMediaRoute = (pathname: string) => pathname.startsWith("/media/") || pathname.startsWith("/title/");
const isKnownAppRoute = (pathname: string) =>
  PUBLIC_ROUTES.has(pathname) || PERSONAL_ROUTES.has(pathname) || isMediaRoute(pathname);

export function AppShell() {
  const profile = useProfile();
  const { session } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  // Global command menu state (Ctrl+K / ⌘K).
  const [commandMenuOpen, setCommandMenuOpen] = useState(false);

  const handleOpenCommandMenu = () => setCommandMenuOpen(true);
  const handleCloseCommandMenu = () => setCommandMenuOpen(false);

  // Global Ctrl+K / ⌘K shortcut to toggle the command menu.
  useCommandShortcut({
    onToggle: handleOpenCommandMenu,
  });

  // Unknown routes render the 404 page publicly instead of being redirected
  // into onboarding by the profile-completeness gate.
  const isPublicRoute =
    PUBLIC_ROUTES.has(location.pathname) ||
    isMediaRoute(location.pathname) ||
    !isKnownAppRoute(location.pathname);

  const isOnboarding = location.pathname === "/onboarding";
  const showSidebar = location.pathname !== "/auth" && !isOnboarding;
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

  const handleSidebarTriggerClick = () => {
    setSidebarOpen(true);
  };

  const handleSidebarClose = () => {
    setSidebarOpen(false);
  };

  return (
    <ThemeProvider>
      <div className="app-background w-full max-w-full transition-colors duration-200">
        {isOnboarding ? (
          /* Focused onboarding chrome: brand + theme switch only. */
          <header className="fixed left-1/2 top-0 z-40 w-full max-w-[1480px] -translate-x-1/2 px-4 sm:px-6 lg:px-8">
            <div className="flex h-16 items-center justify-between gap-3">
              <NavLink
                to="/"
                className="flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-1 pointer-events-auto"
                aria-label="Abhinayam home"
              >
                <AbhinayamLogo variant="icon" className="h-7 w-7" />
                <span className="font-semibold text-lg tracking-tight">Abhinayam</span>
              </NavLink>
              <ThemeSwitch
                variant="menu"
                compact
                themes={["auto", "dark", "light"]}
                labels={["System", "Dark", "Light"]}
                cookie="cineverse-theme"
                attribute="data-theme"
                className="shrink-0"
              />
            </div>
          </header>
        ) : (
          /* Floating Glassmorphic Navbar with Morphing Pill Indicator */
          <FloatingGlassmorphicNavbar
            showSidebarTrigger={showSidebar}
            onSidebarTriggerClick={handleSidebarTriggerClick}
            sidebarOpen={sidebarOpen}
            onNavigate={(href) => navigate(href)}
            onOpenCommandMenu={handleOpenCommandMenu}
          />
        )}

        {/* Floating Sidebar Overlay - rendered at AppShell level for proper z-index stacking */}
        {sidebarOpen && showSidebar && (
          <>
            <div
              className="fixed inset-0 z-[60] bg-black/30 backdrop-blur-sm"
              onClick={handleSidebarClose}
              aria-hidden="true"
            />
            <aside className="fixed left-0 top-0 z-[60] h-full w-[260px]">
              <LiquidGlassExpandableSidebar
                groups={sidebarGroups}
                activeId={location.pathname}
                brand="Abhinayam"
                expanded={true}
                onExpandedChange={handleSidebarClose}
                onNavigate={(item, event) => {
                  event.preventDefault();
                  navigate(item.href);
                  handleSidebarClose();
                }}
                account={account}
              />
            </aside>
          </>
        )}

        {profile.error && !isPublicRoute ? (
          <main className="mx-auto max-w-xl px-4 py-20 pt-24">
            <div className="panel p-8 text-center">
              <h1 className="text-xl font-bold">We couldn't load your profile</h1>
              <p className="mt-2 text-sm text-muted-foreground">{profile.error.message}</p>
              <button className="button-primary mt-5" onClick={() => void profile.refetch()}>Try again</button>
            </div>
          </main>
        ) : (
          <main className={`mx-auto min-h-[calc(100vh-170px)] w-full min-w-0 max-w-[1480px] overflow-x-clip px-4 py-7 sm:px-6 sm:py-10 lg:px-8 pt-20`}>
            <Outlet />
          </main>
        )}
        {/* Extra bottom clearance on the globe home keeps the attribution
            links clear of the fixed bottom category dock. Onboarding keeps a
            focused shell with no global footer. */}
        {!isOnboarding && (
          <AttributionFooter className={location.pathname === "/" ? "pb-28" : undefined} />
        )}

        {/* Global command menu — mounted once here so it lives above all route
            content and portals to document.body. Ctrl+K / ⌘K toggles it from
            any route; search triggers in the navbar/sidebar open it as well. */}
        {commandMenuOpen && (
          <GlobalCommandMenu
            open={commandMenuOpen}
            onClose={handleCloseCommandMenu}
          />
        )}
      </div>
    </ThemeProvider>
  );
}