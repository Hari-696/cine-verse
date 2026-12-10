import {
  parseRankSetting,
  type ProfileDTO,
  type RankSettingDTO,
  type StreamingProviderDTO,
  type UpdateProfileInput,
} from "@cine-verse/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { mapProfileRow } from "../lib/mappers";
import { supabase } from "../lib/supabase";
import { useAuth } from "./useAuth";

export function useProfile() {
  const userId = useAuth().session?.user.id;
  return useQuery({
    queryKey: ["profile", userId],
    enabled: Boolean(userId),
    queryFn: async (): Promise<ProfileDTO> => {
      const { data, error } = await supabase.from("profiles").select("*").eq("id", userId).single();
      if (error) throw error;
      return mapProfileRow(data);
    },
  });
}

export function useRankSettings() {
  const userId = useAuth().session?.user.id;
  return useQuery({
    queryKey: ["rank-settings", userId],
    enabled: Boolean(userId),
    queryFn: async (): Promise<RankSettingDTO[]> => {
      const { data, error } = await supabase.from("user_rank_settings").select("rank, decay_days").order("rank");
      if (error) throw error;
      return (data as { rank: number; decay_days: number }[]).map((setting) =>
        parseRankSetting({ rank: setting.rank, decayDays: setting.decay_days })
      );
    },
  });
}

export function useStreamingProviders() {
  return useQuery({
    queryKey: ["streaming-providers"],
    staleTime: 24 * 60 * 60 * 1000,
    queryFn: async (): Promise<StreamingProviderDTO[]> => {
      const { data, error } = await supabase.from("streaming_providers")
        .select("tmdb_provider_id, name, logo_url, display_priority")
        .order("display_priority")
        .order("name");
      if (error) throw error;
      return (data as {
        tmdb_provider_id: number;
        name: string;
        logo_url: string | null;
        display_priority: number;
      }[]).map((provider) => ({
        id: provider.tmdb_provider_id,
        name: provider.name,
        logoUrl: provider.logo_url,
        displayPriority: provider.display_priority,
      }));
    },
  });
}

export function useUserProviders() {
  const userId = useAuth().session?.user.id;
  return useQuery({
    queryKey: ["user-providers", userId],
    enabled: Boolean(userId),
    queryFn: async (): Promise<number[]> => {
      const { data, error } = await supabase.from("user_providers").select("provider_id");
      if (error) throw error;
      return (data as { provider_id: number }[]).map((provider) => provider.provider_id);
    },
  });
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  const userId = useAuth().session?.user.id;
  return useMutation({
    mutationFn: async (input: UpdateProfileInput) => {
      const { data, error } = await supabase.rpc("update_profile", {
        p_display_name: input.displayName ?? null,
        p_country: input.country === undefined ? null : input.country,
        p_provider_ids: input.providerIds ?? null,
        p_complete_onboarding: input.completeOnboarding ?? false,
      });
      if (error) throw error;
      return mapProfileRow(data);
    },
    onSuccess: (profile) => {
      queryClient.setQueryData(["profile", userId], profile);
      void queryClient.invalidateQueries({ queryKey: ["profile", userId] });
      void queryClient.invalidateQueries({ queryKey: ["user-providers", userId] });
    },
  });
}
