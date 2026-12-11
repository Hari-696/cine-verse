import type {
  Rank,
  UpsertWatchlistEntryInput,
  WatchlistItemDTO,
} from "@cine-verse/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  mapEpisodeProgressRow,
  mapWatchlistItemRow,
  type EpisodeProgressRow,
  type WatchlistItemRow,
} from "../lib/mappers";
import { supabase } from "../lib/supabase";
import { useAuth } from "./useAuth";

export function useWatchlist() {
  const userId = useAuth().session?.user.id;
  return useQuery({
    queryKey: ["watchlist", userId],
    enabled: Boolean(userId),
    queryFn: async (): Promise<WatchlistItemDTO[]> => {
      const { data, error } = await supabase.from("watchlist_items").select(`
        id, media_id, rank, status, watch_status, is_favorite, user_score,
        start_date, end_date, rewatches, notes, season_progress,
        rank_entered_at, decay_days, decay_due_at, watched_episodes,
        total_episodes, created_at, updated_at,
        media:media_items(id, kind, title, original_title, overview, poster_url,
          backdrop_url, release_date, year, canonical_source)
      `).order("rank").order("rank_entered_at");
      if (error) throw error;
      return (data as unknown as WatchlistItemRow[]).map(mapWatchlistItemRow);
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

export type WatchlistEntryMutationInput = UpsertWatchlistEntryInput;

export function useWatchlistEntryMutation() {
  const queryClient = useQueryClient();
  const userId = useAuth().session?.user.id;
  return useMutation({
    mutationFn: async (input: WatchlistEntryMutationInput) => {
      const entry: Record<string, unknown> = {};
      if (input.entry.watchStatus !== undefined) {
        entry.watch_status = input.entry.watchStatus;
      }
      if (input.entry.isFavorite !== undefined) {
        entry.is_favorite = input.entry.isFavorite;
      }
      if (input.entry.userScore !== undefined) {
        entry.user_score = input.entry.userScore;
      }
      if (input.entry.startDate !== undefined) {
        entry.start_date = input.entry.startDate;
      }
      if (input.entry.endDate !== undefined) {
        entry.end_date = input.entry.endDate;
      }
      if (input.entry.rewatches !== undefined) {
        entry.rewatches = input.entry.rewatches;
      }
      if (input.entry.notes !== undefined) {
        entry.notes = input.entry.notes;
      }
      if (input.entry.seasonProgress !== undefined) {
        entry.season_progress = input.entry.seasonProgress;
      }
      const { error } = await supabase.rpc("upsert_watchlist_entry", {
        p_media_id: input.mediaId,
        p_entry: entry,
        p_rank: input.rank ?? null,
        p_watched_episodes: input.watchedEpisodes ?? null,
        p_total_episodes: input.totalEpisodes ?? null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["watchlist", userId] });
      void queryClient.invalidateQueries({ queryKey: ["dismissed-media", userId] });
      void queryClient.invalidateQueries({ queryKey: ["dismissed-media-ids", userId] });
    },
  });
}

export interface EpisodeProgressInput {
  watchlistItemId: string;
  watchedEpisodes: number;
  totalEpisodes?: number;
}

export function useEpisodeProgress() {
  const queryClient = useQueryClient();
  const userId = useAuth().session?.user.id;
  return useMutation({
    mutationFn: async (input: EpisodeProgressInput) => {
      const { data, error } = await supabase.rpc("update_episode_progress", {
        p_watchlist_item_id: input.watchlistItemId,
        p_watched_episodes: input.watchedEpisodes,
        p_total_episodes: input.totalEpisodes ?? null,
      });
      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : data;
      if (!row) throw new Error("Episode progress response was empty.");
      return mapEpisodeProgressRow(row as EpisodeProgressRow);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["watchlist", userId] });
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
