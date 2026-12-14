import type {
  Rank,
  UpsertWatchlistEntryInput,
} from "@cine-verse/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  mapEpisodeProgressRow,
  mapWatchlistItemRow,
  type EpisodeProgressRow,
  type WatchlistItemRow,
  type WatchlistItemWithAliases,
} from "../lib/mappers";
import { supabase } from "../lib/supabase";
import { mapWatchlistEntryPatch } from "../lib/watchlist-entry";
import { useAuth } from "./useAuth";

export function useWatchlist() {
  const userId = useAuth().session?.user.id;
  return useQuery({
    queryKey: ["watchlist", userId],
    enabled: Boolean(userId),
    queryFn: async (): Promise<WatchlistItemWithAliases[]> => {
      const { data, error } = await supabase.from("watchlist_items").select(`
        id, media_id, rank, status, watch_status, is_favorite, user_score,
        start_date, end_date, rewatches, notes, season_progress,
        rank_entered_at, decay_days, decay_due_at, watched_episodes,
        total_episodes, created_at, updated_at,
        media:media_items(id, kind, title, original_title, overview, poster_url,
          backdrop_url, release_date, year, canonical_source, runtime_minutes,
          vote_average, media_external_ids(source, external_id, media_kind),
          anime_series_members(anilist_id))
      `).order("rank").order("rank_entered_at");
      if (error) throw error;
      return (data as unknown as WatchlistItemRow[]).map(mapWatchlistItemRow);
    },
  });
}

export type WatchlistAction =
  | {
      type: "add";
      mediaId: string;
      rank: Rank;
      media: { title: string; posterUrl: string | null; kind: string; year: number | null };
    }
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
    onMutate: async (action) => {
      await queryClient.cancelQueries({ queryKey: ["watchlist", userId] });
      const previousWatchlist = queryClient.getQueryData<WatchlistItemWithAliases[]>(
        ["watchlist", userId],
      );

      queryClient.setQueryData<WatchlistItemWithAliases[]>(
        ["watchlist", userId],
        (old = []) => {
          switch (action.type) {
            case "add":
              if (old.some((item) => item.mediaId === action.mediaId)) return old;
              return [
                {
                  id: crypto.randomUUID(),
                  mediaId: action.mediaId,
                  rank: action.rank,
                  status: "active",
                  watchStatus: null,
                  isFavorite: false,
                  userScore: null,
                  startDate: null,
                  endDate: null,
                  rewatches: 0,
                  notes: null,
                  seasonProgress: {},
                  rankEnteredAt: new Date().toISOString(),
                  decayDays: null,
                  decayDueAt: null,
                  watchedEpisodes: 0,
                  totalEpisodes: null,
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString(),
                  media: {
                    id: action.mediaId,
                    kind: action.media.kind as WatchlistItemWithAliases["media"]["kind"],
                    title: action.media.title,
                    originalTitle: null,
                    overview: "",
                    posterUrl: action.media.posterUrl,
                    backdropUrl: null,
                    releaseDate: action.media.year
                      ? `${action.media.year}-01-01`
                      : null,
                    year: action.media.year,
                    source: "tmdb",
                    matchedSeason: null,
                  },
                  mediaAliases: [action.mediaId],
                  runtimeMinutes: null,
                  communityScore: null,
                } as WatchlistItemWithAliases,
                ...old,
              ];
            case "rank":
              return old.map((item) =>
                item.mediaId === action.mediaId
                  ? ({ ...item, rank: action.rank, rankEnteredAt: new Date().toISOString() } as WatchlistItemWithAliases)
                  : item,
              );
            case "watched":
              return old.map((item) =>
                item.mediaId === action.mediaId
                  ? ({ ...item, status: "watched", decayDueAt: null } as WatchlistItemWithAliases)
                  : item,
              );
            case "restore":
              return old.map((item) =>
                item.mediaId === action.mediaId
                  ? ({ ...item, status: "active", decayDueAt: null } as WatchlistItemWithAliases)
                  : item,
              );
            case "dismiss":
              return old.filter((item) => item.mediaId !== action.mediaId);
            case "undo":
              return old;
          }
        },
      );

      return { previousWatchlist };
    },
    onError: (_err, _action, context) => {
      queryClient.setQueryData(["watchlist", userId], context?.previousWatchlist);
    },
    onSettled: () => {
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
      const entry = mapWatchlistEntryPatch(input.entry);
      const { error } = await supabase.rpc("upsert_watchlist_entry", {
        p_media_id: input.mediaId,
        p_entry: entry,
        p_rank: input.rank ?? null,
        p_watched_episodes: input.watchedEpisodes ?? null,
        p_total_episodes: input.totalEpisodes ?? null,
      });
      if (error) throw error;
    },
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: ["watchlist", userId] });
      const previousWatchlist = queryClient.getQueryData<WatchlistItemWithAliases[]>(
        ["watchlist", userId],
      );

      queryClient.setQueryData<WatchlistItemWithAliases[]>(
        ["watchlist", userId],
        (old = []) =>
          old.map((item) =>
            item.mediaId === input.mediaId
              ? {
                  ...item,
                  ...(input.rank !== undefined
                    ? { rank: input.rank, rankEnteredAt: new Date().toISOString() }
                    : {}),
                  ...(input.entry.watchStatus !== undefined
                    ? {
                        status: input.entry.watchStatus as WatchlistItemWithAliases["status"],
                        decayDueAt:
                          input.entry.watchStatus === "completed"
                            ? null
                            : item.decayDueAt,
                      }
                    : {}),
                  ...(input.watchedEpisodes !== undefined
                    ? { watchedEpisodes: input.watchedEpisodes }
                    : {}),
                  ...(input.totalEpisodes !== undefined
                    ? { totalEpisodes: input.totalEpisodes }
                    : {}),
                  ...(input.entry.isFavorite !== undefined
                    ? { isFavorite: input.entry.isFavorite }
                    : {}),
                  ...(input.entry.userScore !== undefined
                    ? { userScore: input.entry.userScore }
                    : {}),
                  ...(input.entry.startDate !== undefined
                    ? { startDate: input.entry.startDate }
                    : {}),
                  ...(input.entry.endDate !== undefined
                    ? { endDate: input.entry.endDate }
                    : {}),
                  ...(input.entry.rewatches !== undefined
                    ? { rewatches: input.entry.rewatches }
                    : {}),
                  ...(input.entry.notes !== undefined
                    ? { notes: input.entry.notes }
                    : {}),
                  ...(input.entry.seasonProgress !== undefined
                    ? { seasonProgress: input.entry.seasonProgress }
                    : {}),
                }
              : item,
          ),
      );

      return { previousWatchlist };
    },
    onError: (_err, _input, context) => {
      queryClient.setQueryData(["watchlist", userId], context?.previousWatchlist);
    },
    onSettled: () => {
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
