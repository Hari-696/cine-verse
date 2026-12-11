import { createContext, useContext } from "react";
import type {
  WatchlistEditorMediaInput,
  WatchlistMembership,
} from "../lib/watchlist-entry";

export type { WatchlistMembership } from "../lib/watchlist-entry";

export interface WatchlistEntryEditorContextValue {
  openEntry: (media: WatchlistEditorMediaInput) => Promise<boolean>;
  membership: (mediaId: string) => WatchlistMembership;
}

export const WatchlistEntryEditorContext = createContext<
  WatchlistEntryEditorContextValue | null
>(null);

export function useWatchlistEntryEditor(): WatchlistEntryEditorContextValue {
  const context = useContext(WatchlistEntryEditorContext);
  if (!context) {
    throw new Error("useWatchlistEntryEditor must be used within WatchlistEntryProvider.");
  }
  return context;
}
