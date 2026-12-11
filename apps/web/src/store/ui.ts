import { create } from "zustand";

export type WatchlistView = "grid" | "kanban";

interface UiPreferences {
  mobileNavigationOpen: boolean;
  compactWatchlist: boolean;
  watchlistView: WatchlistView;
  setMobileNavigationOpen: (open: boolean) => void;
  toggleCompactWatchlist: () => void;
  setWatchlistView: (view: WatchlistView) => void;
}

// UI preferences only. Supabase queries and mutations remain in TanStack Query.
export const useUiPreferences = create<UiPreferences>((set) => ({
  mobileNavigationOpen: false,
  compactWatchlist: false,
  watchlistView: "grid",
  setMobileNavigationOpen: (mobileNavigationOpen) => set({ mobileNavigationOpen }),
  toggleCompactWatchlist: () =>
    set((state) => ({ compactWatchlist: !state.compactWatchlist })),
  setWatchlistView: (watchlistView) => set({ watchlistView }),
}));
