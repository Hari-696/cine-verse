import { NavLink, Navigate, Outlet, useLocation } from "react-router-dom";
import { useProfile } from "../hooks/useProfile";
import { useUiPreferences } from "../store/ui";
import { useTheme } from "../lib/theme";
import { ThemeProvider } from "../lib/theme";
import { AbhinayamLogo } from "./AbhinayamLogo";
import { AttributionFooter } from "./AttributionFooter";
import { LoadingScreen } from "./LoadingScreen";
import { SearchPalette } from "./SearchPalette";

const navigation = [
  { to: "/watchlist", label: "Watchlist", icon: "▤" },
  { to: "/browse", label: "Browse", icon: "◨" },
  { to: "/settings", label: "Settings", icon: "⚙" },
];

export function AppShell() {
  const profile = useProfile();
  const location = useLocation();
  const mobileOpen = useUiPreferences((state) => state.mobileNavigationOpen);
  const setMobileOpen = useUiPreferences((state) => state.setMobileNavigationOpen);
  const { theme, toggleTheme } = useTheme();

  if (profile.isLoading) return <LoadingScreen />;
  if (profile.data && !profile.data.onboardingCompletedAt) {
    return <Navigate to="/onboarding" replace state={{ from: location.pathname }} />;
  }

  return (
    <ThemeProvider>
      <div className="app-background w-full max-w-full transition-colors duration-200">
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
              {navigation.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) => `rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>

            <button
              type="button"
              className="button-ghost h-9 w-9 shrink-0 rounded-xl border border-border bg-card text-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
              aria-label="Toggle theme"
              onClick={toggleTheme}
            >
              {theme === "dark" ? (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" /></svg>
              ) : (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" /></svg>
              )}
            </button>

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
                {navigation.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) => `flex-1 rounded-lg px-3 py-2.5 text-center text-sm font-semibold ${isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
                  >
                    <span className="mr-2" aria-hidden="true">{item.icon}</span>{item.label}
                  </NavLink>
                ))}
              </div>
            </nav>
          )}
        </header>
        )}

        {profile.error ? (
          <main className="mx-auto max-w-xl px-4 py-20">
            <div className="panel p-8 text-center">
              <h1 className="text-xl font-bold">We couldn’t load your profile</h1>
              <p className="mt-2 text-sm text-muted-foreground">{profile.error.message}</p>
              <button className="button-primary mt-5" onClick={() => void profile.refetch()}>Try again</button>
            </div>
          </main>
        ) : (
          <main className="mx-auto min-h-[calc(100vh-170px)] w-full min-w-0 max-w-[1480px] overflow-x-clip px-4 py-7 sm:px-6 sm:py-10 lg:px-8">
            <Outlet />
          </main>
        )}
        <AttributionFooter />
      </div>
    </ThemeProvider>
  );
}
