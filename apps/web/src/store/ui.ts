import { create } from "zustand";

interface UiPreferences {
  mobileNavigationOpen: boolean;
  compactWatchlist: boolean;
  setMobileNavigationOpen: (open: boolean) => void;
  toggleCompactWatchlist: () => void;
}

// UI preferences only. Supabase queries and mutations remain in TanStack Query.
export const useUiPreferences = create<UiPreferences>((set) => ({
  mobileNavigationOpen: false,
  compactWatchlist: false,
  setMobileNavigationOpen: (mobileNavigationOpen) => set({ mobileNavigationOpen }),
  toggleCompactWatchlist: () =>
    set((state) => ({ compactWatchlist: !state.compactWatchlist })),
}));
