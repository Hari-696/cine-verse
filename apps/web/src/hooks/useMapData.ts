import { useQuery } from "@tanstack/react-query";
import { supabase } from "../lib/supabase";
import {
  groupWatchlistByCountry,
  mapMapWatchlistRow,
  type MapCountry,
  type MapWatchlistRow,
} from "../lib/map";
import { useAuth } from "./useAuth";

/** Fetch the active watchlist and group titles by country of origin.
 *
 * This is a read-only query. Ownership is enforced by RLS
 * (`watchlist_items_select_self`), so the client never sends a user id and no
 * caller-scoped RPC is required for reads.
 */
export function useMapData() {
  const userId = useAuth().session?.user.id;

  return useQuery({
    queryKey: ["map", userId],
    enabled: Boolean(userId),
    queryFn: async (): Promise<MapCountry[]> => {
      const { data, error } = await supabase.from("watchlist_items")
        .select(`
          id, rank, status, watch_status,
          media:media_items(id, title, poster_url, release_date, year, kind,
            origin_countries)
        `)
        .eq("status", "active")
        .order("rank", { ascending: true });
      if (error) throw error;
      const entries = (data as unknown as MapWatchlistRow[]).map(
        mapMapWatchlistRow,
      );
      return groupWatchlistByCountry(entries);
    },
  });
}
