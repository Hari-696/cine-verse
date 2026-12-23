import { DECAY_RANKS, DEFAULT_DECAY_DAYS, isValidDecayDays, type ProfileDTO, type RankSettingDTO } from "@cine-verse/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Poster } from "../components/Poster";
import { RankSettingsFields, type RankDecayValues } from "../components/RankSettingsFields";
import { useAuth } from "../hooks/useAuth";
import { useProfile, useRankSettings, useStreamingProviders, useUpdateProfile, useUserProviders } from "../hooks/useProfile";
import { useDismissedMedia, useWatchlistAction } from "../hooks/useWatchlist";
import { COUNTRIES } from "../lib/countries";
import { errorMessage } from "../lib/format";
import { supabase } from "../lib/supabase";
import { AppCombobox } from "../components/ui/combobox";
import { MotionBreadcrumb } from "../components/ui/motion-breadcrumb";
import { Settings as SettingsIcon } from "lucide-react";

function decayValues(settings: RankSettingDTO[]): RankDecayValues {
  return {
    1: settings.find((setting) => setting.rank === 1)?.decayDays ?? DEFAULT_DECAY_DAYS[1],
    2: settings.find((setting) => setting.rank === 2)?.decayDays ?? DEFAULT_DECAY_DAYS[2],
    3: settings.find((setting) => setting.rank === 3)?.decayDays ?? DEFAULT_DECAY_DAYS[3],
    4: settings.find((setting) => setting.rank === 4)?.decayDays ?? DEFAULT_DECAY_DAYS[4],
  };
}

function ProfileSettings({ profile }: { profile: ProfileDTO }) {
  const update = useUpdateProfile();
  const [displayName, setDisplayName] = useState(profile.displayName ?? "");
  const [country, setCountry] = useState(profile.country ?? "");
  const [message, setMessage] = useState<string | null>(null);
  return (
    <form className="panel p-5 sm:p-6" onSubmit={(event) => { event.preventDefault(); setMessage(null); void update.mutateAsync({ displayName: displayName.trim(), country }).then(() => setMessage("Profile saved.")).catch((reason) => setMessage(errorMessage(reason))); }}>
      <h2 className="text-lg font-bold">Profile & region</h2><p className="mt-1 text-xs text-muted-foreground">Your country controls regional watch provider availability.</p>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <label className="text-sm font-medium leading-none">Display name</label>
          <input
            className="w-full h-10 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900/80 px-3 py-2 text-sm leading-none text-zinc-900 dark:text-zinc-100 transition-colors focus:outline-none focus:ring-1 focus:ring-zinc-500 dark:focus:ring-zinc-400 focus:border-zinc-500 dark:focus:border-zinc-700"
            maxLength={80}
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-2">
          <label className="text-sm font-medium leading-none">Country</label>
          <AppCombobox
            items={COUNTRIES.map(([code, name]) => ({ label: name, value: code }))}
            value={country || null}
            onValueChange={setCountry}
            placeholder="Select your country"
            searchable
          />
        </div>
      </div>
      <div className="mt-4 flex items-center gap-3"><button className="button-primary text-sm" disabled={update.isPending}>{update.isPending ? "Saving…" : "Save profile"}</button>{message && <p className="text-xs text-muted-foreground" role="status">{message}</p>}</div>
    </form>
  );
}

function DecaySettings({ profile, settings }: { profile: ProfileDTO; settings: RankSettingDTO[] }) {
  const queryClient = useQueryClient();
  const [values, setValues] = useState(() => decayValues(settings));
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function save(event: FormEvent) {
    event.preventDefault();
    setMessage(null);
    if (DECAY_RANKS.some((rank) => !isValidDecayDays(values[rank]))) { setMessage("Use whole numbers from 1 to 365 days."); return; }
    setPending(true);
    try {
      const results = await Promise.all(DECAY_RANKS.map((rank) => supabase.rpc("set_rank_decay", { p_rank: rank, p_decay_days: values[rank] })));
      const failure = results.find((result) => result.error)?.error;
      if (failure) throw failure;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["rank-settings", profile.id] }),
        queryClient.invalidateQueries({ queryKey: ["watchlist", profile.id] }),
      ]);
      setMessage("Decay settings and active deadlines updated.");
    } catch (reason) { setMessage(errorMessage(reason)); } finally { setPending(false); }
  }

  return (
    <form className="panel p-5 sm:p-6" onSubmit={(event) => void save(event)}>
      <h2 className="text-lg font-bold">Priority decay</h2><p className="mt-1 text-xs leading-relaxed text-muted-foreground">When each timer ends, <span className="font-semibold text-muted-foreground">priority drops</span>. Changing a setting recalculates active deadlines in that rank.</p>
      <div className="mt-5"><RankSettingsFields values={values} disabled={pending} onChange={(rank, days) => setValues((current) => ({ ...current, [rank]: days }))} /></div>
      <div className="mt-4 flex items-center gap-3"><button className="button-primary text-sm" disabled={pending}>{pending ? "Recalculating…" : "Save decay settings"}</button>{message && <p className="text-xs text-muted-foreground" role="status">{message}</p>}</div>
    </form>
  );
}

function ProviderSettings({ owned }: { owned: number[] }) {
  const providers = useStreamingProviders();
  const update = useUpdateProfile();
  const [selected, setSelected] = useState(new Set(owned));
  const [message, setMessage] = useState<string | null>(null);
  return (
    <section className="panel p-5 sm:p-6">
      <h2 className="text-lg font-bold">Your streaming providers</h2><p className="mt-1 text-xs text-muted-foreground">Select only services you already have. Cine-Verse never sells subscriptions.</p>
      <div className="mt-5 flex flex-wrap gap-2">{providers.data?.map((provider) => <button key={provider.id} type="button" aria-pressed={selected.has(provider.id)} className={`rounded-xl border px-3 py-2 text-xs font-medium ${selected.has(provider.id) ? "border-accent bg-accent/15 text-accent-bright" : "border-border bg-muted text-muted-foreground"}`} onClick={() => setSelected((current) => { const next = new Set(current); if (next.has(provider.id)) next.delete(provider.id); else next.add(provider.id); return next; })}>{selected.has(provider.id) ? "✓ " : ""}{provider.name}</button>)}</div>
      {providers.error && <p className="mt-4 text-xs text-destructive">{errorMessage(providers.error)}</p>}
      <div className="mt-4 flex items-center gap-3"><button className="button-primary text-sm" disabled={update.isPending} onClick={() => { setMessage(null); void update.mutateAsync({ providerIds: [...selected] }).then(() => setMessage("Providers saved.")).catch((reason) => setMessage(errorMessage(reason))); }}>{update.isPending ? "Saving…" : "Save providers"}</button>{message && <p className="text-xs text-muted-foreground">{message}</p>}</div>
    </section>
  );
}

function DismissedSettings() {
  const dismissed = useDismissedMedia();
  const action = useWatchlistAction();
  return (
    <section className="panel p-5 sm:p-6">
      <h2 className="text-lg font-bold">Dismissed titles</h2><p className="mt-1 text-xs text-muted-foreground">Dismissed titles disappear from search. Undoing does not automatically restore a removed watchlist entry.</p>
      {dismissed.isLoading ? <div className="mt-5 h-16 animate-pulse rounded-xl bg-muted" /> : dismissed.data?.length ? <ul className="mt-5 space-y-2">{dismissed.data.map((item) => <li key={item.mediaId} className="flex items-center gap-3 rounded-xl border border-border bg-muted p-3"><Poster title={item.title} url={item.posterUrl} className="h-14 w-10 shrink-0 rounded-md" /><span className="line-clamp-2 flex-1 text-sm font-medium text-muted-foreground">{item.title}</span><button className="button-secondary shrink-0 px-3 py-1.5 text-xs" disabled={action.isPending} onClick={() => void action.mutate({ type: "undo", mediaId: item.mediaId })}>Undo</button></li>)}</ul> : <p className="mt-5 text-sm text-muted-foreground">No dismissed titles. Your discovery feed is wide open.</p>}
      {action.error && <p className="mt-3 text-xs text-destructive">{errorMessage(action.error)}</p>}
    </section>
  );
}

export function SettingsPage() {
  const profile = useProfile();
  const settings = useRankSettings();
  const providers = useUserProviders();
  const { signOut } = useAuth();
  const navigate = useNavigate();
  if (profile.isLoading || settings.isLoading || providers.isLoading) return <div className="panel h-80 animate-pulse bg-white/3" />;
  if (!profile.data) return <div className="panel p-6 text-sm text-destructive">{errorMessage(profile.error)}</div>;

  const breadcrumbItems = [
    {
      label: "Settings",
      href: "/settings",
      icon: <SettingsIcon className="h-3.5 w-3.5" />,
    },
  ];

  return (
    <div className="mx-auto max-w-4xl">
      {/* Motion Breadcrumb */}
      <div className="mx-auto max-w-[1480px] px-4 sm:px-6 lg:px-8 pb-4">
        <MotionBreadcrumb items={breadcrumbItems} maxVisibleItems={5} />
      </div>

      <p className="text-xs font-bold uppercase tracking-[0.24em] text-cyan">Preferences</p><h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">Settings</h1><p className="mt-2 text-sm text-muted-foreground">Tune your region, providers, and how quickly priority drops.</p>
      <div className="mt-8 space-y-5">
        <ProfileSettings profile={profile.data} />
        <DecaySettings profile={profile.data} settings={settings.data ?? []} />
        <ProviderSettings owned={providers.data ?? []} />
        <DismissedSettings />
        <section className="panel flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"><div><h2 className="font-bold">Your session</h2><p className="mt-1 text-xs text-muted-foreground">Sign out on this device. Your watchlist stays safely in Supabase.</p></div><button className="button-secondary shrink-0" onClick={() => void signOut().then(() => navigate("/auth", { replace: true }))}>Sign out</button></section>
      </div>
    </div>
  );
}