import {
  parseWatchlistItem,
  type MediaSummaryDTO,
  type Rank,
  type WatchlistItemDTO,
} from "@cine-verse/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../lib/supabase";
import { useAuth } from "./useAuth";

interface WatchlistRow {
  id: string;
  media_id: string;
  rank: number;
  status: string;
  rank_entered_at: string;
  decay_days: number | null;
  decay_due_at: string | null;
  created_at: string;
  updated_at: string;
  media: {
    id: string;
    kind: string;
    title: string;
    original_title: string | null;
    overview: string;
    poster_url: string | null;
    backdrop_url: string | null;
    release_date: string | null;
    year: number | null;
    canonical_source: string;
  };
}

function toWatchlistItem(row: WatchlistRow): WatchlistItemDTO {
  const media: MediaSummaryDTO = {
    id: row.media.id,
    kind: row.media.kind as MediaSummaryDTO["kind"],
    title: row.media.title,
    originalTitle: row.media.original_title,
    overview: row.media.overview,
    posterUrl: row.media.poster_url,
    backdropUrl: row.media.backdrop_url,
    releaseDate: row.media.release_date,
    year: row.media.year,
    source: row.media.canonical_source as MediaSummaryDTO["source"],
    matchedSeason: null,
  };
  return parseWatchlistItem({
    id: row.id,
    mediaId: row.media_id,
    rank: row.rank,
    status: row.status,
    rankEnteredAt: row.rank_entered_at,
    decayDays: row.decay_days,
    decayDueAt: row.decay_due_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    media,
  });
}

export function useWatchlist() {
  const userId = useAuth().session?.user.id;
  return useQuery({
    queryKey: ["watchlist", userId],
    enabled: Boolean(userId),
    queryFn: async (): Promise<WatchlistItemDTO[]> => {
      const { data, error } = await supabase.from("watchlist_items").select(`
        id, media_id, rank, status, rank_entered_at, decay_days, decay_due_at,
        created_at, updated_at,
        media:media_items(id, kind, title, original_title, overview, poster_url,
          backdrop_url, release_date, year, canonical_source)
      `).order("rank").order("rank_entered_at");
      if (error) throw error;
      return (data as unknown as WatchlistRow[]).map(toWatchlistItem);
    },
  });
}

export type WatchlistAction =
  | { type: "add"; mediaId: string; rank: Rank }
  | { type: "rank"; mediaId: string; rank: Rank }
  | { type: "watched" | "restore" | "dismiss" | "undo"; mediaId: string };

export function useWatchlistAction() {
  const queryClient = useQueryClient();
  const userId = useAuth().session?.user.id;
  return useMutation({
    mutationFn: async (action: WatchlistAction) => {
      let result;
      switch (action.type) {
        case "add":
          result = await supabase.rpc("add_to_watchlist", {
            p_media_id: action.mediaId,
            p_rank: action.rank,
          });
          break;
        case "rank":
          result = await supabase.rpc("set_watchlist_rank", {
            p_media_id: action.mediaId,
            p_rank: action.rank,
          });
          break;
        case "watched":
          result = await supabase.rpc("mark_watchlist_watched", { p_media_id: action.mediaId });
          break;
        case "restore":
          result = await supabase.rpc("restore_watchlist_item", { p_media_id: action.mediaId });
          break;
        case "dismiss":
          result = await supabase.rpc("dismiss_media", { p_media_id: action.mediaId });
          break;
        case "undo":
          result = await supabase.rpc("undo_dismissal", { p_media_id: action.mediaId });
          break;
      }
      if (result.error) throw result.error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["watchlist", userId] });
      void queryClient.invalidateQueries({ queryKey: ["dismissed-media", userId] });
      void queryClient.invalidateQueries({ queryKey: ["dismissed-media-ids", userId] });
    },
  });
}

export function useDismissedMedia() {
  const userId = useAuth().session?.user.id;
  return useQuery({
    queryKey: ["dismissed-media", userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase.from("dismissed_media")
        .select("media_id, media:media_items(title, poster_url)");
      if (error) throw error;
      return (data as unknown as {
        media_id: string;
        media: { title: string; poster_url: string | null };
      }[]).map((entry) => ({
        mediaId: entry.media_id,
        title: entry.media.title,
        posterUrl: entry.media.poster_url,
      }));
    },
  });
}

export function useDismissedIds() {
  const userId = useAuth().session?.user.id;
  return useQuery({
    queryKey: ["dismissed-media-ids", userId],
    enabled: Boolean(userId),
    queryFn: async (): Promise<Set<string>> => {
      const { data, error } = await supabase.from("dismissed_media").select("media_id");
      if (error) throw error;
      return new Set((data as { media_id: string }[]).map((entry) => entry.media_id));
    },
  });
}
