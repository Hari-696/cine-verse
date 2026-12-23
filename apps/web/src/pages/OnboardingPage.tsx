import {
  DECAY_RANKS,
  DEFAULT_DECAY_DAYS,
  isValidDecayDays,
  type DecayRank,
  type ProfileDTO,
  type RankSettingDTO,
} from "@cine-verse/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { RankSettingsFields, type RankDecayValues } from "../components/RankSettingsFields";
import { useProfile, useRankSettings, useStreamingProviders, useUpdateProfile, useUserProviders } from "../hooks/useProfile";
import { COUNTRIES } from "../lib/countries";
import { errorMessage } from "../lib/format";
import { supabase } from "../lib/supabase";
import { AbhinayamLogo } from "../components/AbhinayamLogo";
import { AppCombobox } from "../components/ui/combobox";
import { LiquidButton } from "../components/ui/liquid-glass-button";

function initialDecay(settings: RankSettingDTO[]): RankDecayValues {
  return Object.fromEntries(
    DECAY_RANKS.map((rank) => [rank, settings.find((setting) => setting.rank === rank)?.decayDays ?? DEFAULT_DECAY_DAYS[rank]]),
  ) as unknown as RankDecayValues;
}

function OnboardingForm({
  profile,
  settings,
  ownedProviders,
}: {
  profile: ProfileDTO;
  settings: RankSettingDTO[];
  ownedProviders: number[];
}) {
  const providers = useStreamingProviders();
  const updateProfile = useUpdateProfile();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const [displayName, setDisplayName] = useState(profile.displayName ?? "");
  const [country, setCountry] = useState(profile.country ?? "");
  const [selectedProviders, setSelectedProviders] = useState(new Set(ownedProviders));
  const [decay, setDecay] = useState(() => initialDecay(settings));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function complete(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!country) {
      setError("Choose your country to personalize availability.");
      return;
    }
    if (DECAY_RANKS.some((rank) => !isValidDecayDays(decay[rank]))) {
      setError("Decay must be a whole number from 1 to 365 days for Ranks 1–4.");
      return;
    }
    setPending(true);
    try {
      const rankResults = await Promise.all(DECAY_RANKS.map((rank) =>
        supabase.rpc("set_rank_decay", { p_rank: rank, p_decay_days: decay[rank] })
      ));
      const rankError = rankResults.find((result) => result.error)?.error;
      if (rankError) throw rankError;
      await updateProfile.mutateAsync({
        displayName: displayName.trim(),
        country,
        providerIds: [...selectedProviders],
        completeOnboarding: true,
      });
      await queryClient.invalidateQueries({ queryKey: ["rank-settings", profile.id] });
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from && from !== "/onboarding" ? from : "/watchlist", { replace: true });
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={(event) => void complete(event)} className="space-y-6">
      <section className="panel p-5 sm:p-6">
        <div className="mb-5 flex items-center gap-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent/15 text-sm font-bold text-accent-bright">1</span>
          <div><h2 className="font-bold">Make it yours</h2><p className="text-xs text-muted-foreground">Your name and region power a more relevant catalog.</p></div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium leading-none">Display name</label>
            <input
              className="w-full h-10 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900/80 px-3 py-2 text-sm leading-none text-zinc-900 dark:text-zinc-100 transition-colors focus:outline-none focus:ring-1 focus:ring-zinc-500 dark:focus:ring-zinc-400 focus:border-zinc-500 dark:focus:border-zinc-700"
              value={displayName}
              maxLength={80}
              onChange={(event) => setDisplayName(event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium leading-none">
              Country <span className="text-destructive">*</span>
            </label>
            <AppCombobox
              items={COUNTRIES.map(([code, name]) => ({ label: name, value: code }))}
              value={country || null}
              onValueChange={setCountry}
              placeholder="Select your country"
              searchable
            />
          </div>
        </div>
      </section>

      <section className="panel p-5 sm:p-6">
        <div className="mb-5 flex items-center gap-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent/15 text-sm font-bold text-accent-bright">2</span>
          <div><h2 className="font-bold">Where do you watch?</h2><p className="text-xs text-muted-foreground">Optional. Choose the services you already own—no subscriptions sold here.</p></div>
        </div>
        {providers.isLoading ? <div className="h-20 animate-pulse rounded-xl bg-muted" /> : providers.data?.length ? (
          <div className="flex flex-wrap gap-2">
            {providers.data.map((provider) => {
              const selected = selectedProviders.has(provider.id);
              return (
                <button
                  key={provider.id}
                  type="button"
                  aria-pressed={selected}
                  className={`rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-colors ${selected ? "border-accent bg-accent/15 text-accent-bright" : "border-border bg-muted text-muted-foreground hover:border-muted hover:text-foreground"}`}
                  onClick={() => setSelectedProviders((current) => {
                    const next = new Set(current);
                    if (next.has(provider.id)) next.delete(provider.id); else next.add(provider.id);
                    return next;
                  })}
                >
                  {selected && <span className="mr-1.5">✓</span>}{provider.name}
                </button>
              );
            })}
          </div>
        ) : <p className="text-sm text-muted-foreground">The provider catalog is not available yet. You can continue and set this later.</p>}
      </section>

      <section className="panel p-5 sm:p-6">
        <div className="mb-5 flex items-center gap-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent/15 text-sm font-bold text-accent-bright">3</span>
          <div><h2 className="font-bold">Set your pace</h2><p className="text-xs text-muted-foreground">When time runs out, priority drops one level. Rank 5 never decays.</p></div>
        </div>
        <RankSettingsFields values={decay} disabled={pending} onChange={(rank: DecayRank, days: number) => setDecay((current) => ({ ...current, [rank]: days }))} />
      </section>

      {error && <p className="rounded-xl border border-rose-400/20 bg-rose-400/8 p-3 text-sm text-rose-200" role="alert">{error}</p>}
      <div className="flex flex-col-reverse items-center justify-between gap-3 sm:flex-row">
        <p className="text-center text-xs text-muted-foreground sm:text-left">You can change all of these preferences later.</p>
        <LiquidButton
          variant="default"
          size="lg"
          className="w-full sm:w-auto"
          disabled={pending || updateProfile.isPending}
        >
          {pending ? "Building your watchlist…" : "Enter Cine-Verse →"}
        </LiquidButton>
      </div>
    </form>
  );
}

export function OnboardingPage() {
  const profile = useProfile();
  const settings = useRankSettings();
  const providers = useUserProviders();
  if (profile.isLoading || settings.isLoading || providers.isLoading) {
    return <div className="app-background min-h-screen flex items-center justify-center text-sm text-muted-foreground">Preparing your preferences…</div>;
  }
  // If no profile data yet, show the form with empty defaults instead of blank screen
  if (profile.error || settings.error || providers.error || !profile.data) {
    // Still render the form with empty state; the form will handle the missing data
    // But we need to provide default values to prevent blank screen
    return (
      <div className="app-background min-h-screen py-8 sm:py-12">
        <main className="mx-auto max-w-3xl px-4 sm:px-6">
          <div className="mb-9">
            <div className="mb-7 flex items-center"><AbhinayamLogo variant="full" className="h-8 w-auto" /></div>
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-cyan">A quick first orbit</p>
            <h1 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">Tune your universe.</h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">Three small choices now make discovery and watch provider information more useful from day one.</p>
          </div>
          <OnboardingForm profile={{ id: "00000000-0000-0000-0000-000000000000", displayName: "", country: "", onboardingCompletedAt: null }} settings={settings.data ?? []} ownedProviders={providers.data ?? []} />
        </main>
      </div>
    );
  }

  return (
    <div className="app-background min-h-screen py-8 sm:py-12">
      <main className="mx-auto max-w-3xl px-4 sm:px-6">
        <div className="mb-9">
          <div className="mb-7 flex items-center"><AbhinayamLogo variant="full" className="h-8 w-auto" /></div>
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-cyan">A quick first orbit</p>
          <h1 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">Tune your universe.</h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">Three small choices now make discovery and watch provider information more useful from day one.</p>
        </div>
        <OnboardingForm profile={profile.data} settings={settings.data ?? []} ownedProviders={providers.data ?? []} />
      </main>
    </div>
  );
}
