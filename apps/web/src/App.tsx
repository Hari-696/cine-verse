import { EdgeRequestError } from "./lib/edge";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NuqsAdapter } from "nuqs/adapters/react-router/v7";
import { useEffect, useRef, Suspense, lazy } from "react";
import {
  BrowserRouter,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { AppShell } from "./components/AppShell";
import { LoadingScreen } from "./components/LoadingScreen";
import { WatchlistEntryProvider } from "./components/WatchlistEntryEditor";
import { AuthProvider, useAuth } from "./hooks/useAuth";
import { AuthPage } from "./pages/AuthPage";
import { HomePage } from "./pages/HomePage";
import { TitlePage } from "./pages/TitlePage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { supabase } from "./lib/supabase";

const BrowsePage = lazy(() =>
  import("./pages/BrowsePage").then((mod) => ({ default: mod.BrowsePage })),
);
const WatchlistPage = lazy(() =>
  import("./pages/WatchlistPage").then((mod) => ({
    default: mod.WatchlistPage,
  })),
);
const SettingsPage = lazy(() =>
  import("./pages/SettingsPage").then((mod) => ({
    default: mod.SettingsPage,
  })),
);
const AnalyticsPage = lazy(() =>
  import("./pages/AnalyticsPage").then((mod) => ({
    default: mod.AnalyticsPage,
  })),
);
const OnboardingPage = lazy(() =>
  import("./pages/OnboardingPage").then((mod) => ({
    default: mod.OnboardingPage,
  })),
);

/** 4xx errors (bad request, unauthorized, forbidden, not found) will never
 * succeed on retry, so fail once instead of refetching invalid requests. */
function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (
    error instanceof EdgeRequestError &&
    error.status >= 400 &&
    error.status < 500
  ) {
    return false;
  }
  return failureCount < 1;
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: shouldRetryQuery, refetchOnWindowFocus: false, staleTime: 30_000 },
    mutations: { retry: 0 },
  },
});

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { session, loading } = useAuth();
  const location = useLocation();
  if (loading) return <LoadingScreen />;
  if (!session) return <Navigate to="/auth" replace state={{ from: location.pathname }} />;
  return children;
}

/** Ensures an anonymous Supabase session exists on public discovery routes so
 * Edge Function calls (e.g. media-globe, media-detail) succeed without
 * redirecting the user to /auth. Sign-in happens in the background and never
 * blocks rendering. Anonymous sign-ins are already enabled on Mumbai.
 *
 * Also mounts WatchlistEntryProvider for the whole public route group so
 * TitleSidebar and TitleDetailTabs' WatchlistPosterAction can open the
 * watchlist entry editor on public title pages. Anonymous sessions carry a
 * real auth.uid(), so caller-scoped watchlist RPCs accept them; + buttons
 * stay disabled while membership is "unknown" (query not yet succeeded), so
 * the editor never opens in a broken state. The provider persists across
 * public route navigations, sharing one watchlist cache; personal routes keep
 * their own provider inside RequireAuth and the route groups are disjoint,
 * so providers never nest. */
function EnsureAnonSession() {
  const { session, loading } = useAuth();
  const attempted = useRef(false);
  useEffect(() => {
    if (loading || session) return;
    if (attempted.current) return;
    attempted.current = true;
    void supabase.auth.signInAnonymously().catch(() => {
      // Anonymous sign-in is non-blocking; public routes degrade gracefully.
    });
  }, [loading, session]);
  return (
    <WatchlistEntryProvider>
      <Outlet />
    </WatchlistEntryProvider>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          {/* URL query-state adapter (nuqs) for globe filter params — this is
              a Vite + React Router v7 app, so the react-router/v7 adapter is
              the correct one (never nuqs/adapters/next/*). */}
          <NuqsAdapter>
            <Routes>
              <Route path="/auth" element={<AuthPage />} />

              {/* AppShell provides the shared layout (sidebar + dock) for every
                  route except /auth. Public routes stay behind EnsureAnonSession
                  (never redirect to /auth); personal routes stay behind
                  RequireAuth. */}

              <Route element={<AppShell />}>
                <Route element={<EnsureAnonSession />}>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/onboarding" element={<Suspense fallback={<LoadingScreen />}><OnboardingPage /></Suspense>} />
                  <Route path="/browse" element={<Suspense fallback={<LoadingScreen />}><BrowsePage /></Suspense>} />
                  <Route path="/media/:mediaId" element={<TitlePage />} />
                  <Route path="/title/:mediaId" element={<TitlePage />} />
                  {/* Future discovery routes stay public: /trending, /analytics, /schedule */}
                </Route>

                <Route element={<RequireAuth><WatchlistEntryProvider><Outlet /></WatchlistEntryProvider></RequireAuth>}>
                  <Route path="/watchlist" element={<Suspense fallback={<LoadingScreen />}><WatchlistPage /></Suspense>} />
                  <Route path="/settings" element={<Suspense fallback={<LoadingScreen />}><SettingsPage /></Suspense>} />
                </Route>

                <Route path="/analytics" element={<Suspense fallback={<LoadingScreen />}><AnalyticsPage /></Suspense>} />

                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Routes>
          </NuqsAdapter>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
