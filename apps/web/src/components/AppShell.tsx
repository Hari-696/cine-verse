import { NavLink, Navigate, Outlet, useLocation } from "react-router-dom";
import { useProfile } from "../hooks/useProfile";
import { useUiPreferences } from "../store/ui";
import { AttributionFooter } from "./AttributionFooter";
import { LoadingScreen } from "./LoadingScreen";
import { SearchPalette } from "./SearchPalette";

const navigation = [
  { to: "/watchlist", label: "Watchlist", icon: "▤" },
  { to: "/settings", label: "Settings", icon: "⚙" },
];

export function AppShell() {
  const profile = useProfile();
  const location = useLocation();
  const mobileOpen = useUiPreferences((state) => state.mobileNavigationOpen);
  const setMobileOpen = useUiPreferences((state) => state.setMobileNavigationOpen);

  if (profile.isLoading) return <LoadingScreen />;
  if (profile.data && !profile.data.onboardingCompletedAt) {
    return <Navigate to="/onboarding" replace state={{ from: location.pathname }} />;
  }

  return (
    <div className="app-background w-full max-w-full">
      <header className="sticky top-0 z-40 w-full max-w-full border-b border-line/80 bg-ink/90 backdrop-blur-xl">
        <div className="mx-auto flex h-[72px] w-full min-w-0 max-w-[1480px] items-center gap-3 px-4 sm:gap-6 sm:px-6 lg:px-8">
          <NavLink to="/watchlist" className="flex shrink-0 items-center gap-2.5" aria-label="Cine-Verse home">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-accent/40 bg-accent/15 text-lg text-accent-bright shadow-[0_0_25px_rgb(139_92_246/15%)]">✦</span>
            <span className="hidden text-lg font-black tracking-[-0.04em] min-[420px]:inline">Cine<span className="text-accent-bright">·Verse</span></span>
          </NavLink>

          <nav className="hidden min-w-0 items-center gap-1 md:flex" aria-label="Main navigation">
            {navigation.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => `rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${isActive ? "bg-white/8 text-white" : "text-muted hover:text-white"}`}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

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
          <nav className="border-t border-line px-4 py-3 md:hidden" aria-label="Mobile navigation">
            <div className="mx-auto flex w-full min-w-0 max-w-[1480px] gap-2">
              {navigation.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) => `flex-1 rounded-lg px-3 py-2.5 text-center text-sm font-semibold ${isActive ? "bg-accent/15 text-accent-bright" : "text-muted"}`}
                >
                  <span className="mr-2" aria-hidden="true">{item.icon}</span>{item.label}
                </NavLink>
              ))}
            </div>
          </nav>
        )}
      </header>

      {profile.error ? (
        <main className="mx-auto max-w-xl px-4 py-20">
          <div className="panel p-8 text-center">
            <h1 className="text-xl font-bold">We couldn’t load your profile</h1>
            <p className="mt-2 text-sm text-muted">{profile.error.message}</p>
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
  );
}
