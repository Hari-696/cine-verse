import { RANK_DEFINITIONS } from "@cine-verse/contracts";
import { useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { LoadingScreen } from "../components/LoadingScreen";
import { errorMessage } from "../lib/format";
import { supabase } from "../lib/supabase";

export function AuthPage() {
  const { session, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mode, setMode] = useState<"sign-in" | "sign-up">("sign-in");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  if (loading) return <LoadingScreen label="Restoring your session…" />;
  if (session) return <Navigate to="/watchlist" replace />;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setPending(true);
    try {
      if (mode === "sign-up") {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { display_name: displayName.trim() } },
        });
        if (signUpError) throw signUpError;
        if (!data.session) {
          setMessage("Check your inbox to confirm your account, then sign in.");
          return;
        }
        navigate("/onboarding", { replace: true });
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
        if (signInError) throw signInError;
        const from = (location.state as { from?: string } | null)?.from ?? "/watchlist";
        navigate(from, { replace: true });
      }
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="app-background min-h-screen lg:grid lg:grid-cols-[1.05fr_0.95fr]">
      <section className="relative hidden overflow-hidden border-r border-border/60 lg:flex lg:flex-col lg:justify-between lg:p-14 xl:p-20">
        <div className="absolute -left-32 top-1/3 h-96 w-96 rounded-full bg-violet-600/10 blur-3xl" />
        <div className="relative flex items-center gap-3 text-xl font-black tracking-[-0.04em]">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-accent/40 bg-accent/15 text-accent-bright">✦</span>
          Cine<span className="-ml-3 text-accent-bright">·Verse</span>
        </div>
        <div className="relative max-w-xl">
          <p className="mb-5 text-xs font-bold uppercase tracking-[0.3em] text-cyan">One universe. Your priorities.</p>
          <h1 className="text-5xl font-black leading-[1.05] tracking-[-0.055em] xl:text-6xl">
            Every story you love.<br /><span className="text-accent-bright">In perfect orbit.</span>
          </h1>
          <p className="mt-6 max-w-lg text-lg leading-relaxed text-muted-foreground">
            Discover global cinema, regional dramas, series, and anime—then decide what deserves your attention now.
          </p>
          <div className="mt-9 flex flex-wrap gap-2">
            {RANK_DEFINITIONS.map((rank) => (
              <span key={rank.rank} className="rounded-full border border-border bg-card/70 px-3 py-1.5 text-xs text-muted-foreground">
                <strong className="mr-1.5 text-foreground">R{rank.rank}</strong>{rank.label}
              </span>
            ))}
          </div>
        </div>
        <p className="relative text-xs text-muted-foreground">Open source · Built for the free tier · Your data stays yours</p>
      </section>

      <main className="flex min-h-screen items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md">
          <div className="mb-10 flex items-center gap-3 text-xl font-black tracking-[-0.04em] lg:hidden">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-accent/40 bg-accent/15 text-accent-bright">✦</span>
            Cine<span className="-ml-3 text-accent-bright">·Verse</span>
          </div>
          <p className="text-sm font-semibold text-accent-bright">Welcome to your watchlist</p>
          <h2 className="mt-2 text-3xl font-black tracking-tight">{mode === "sign-in" ? "Back for another story?" : "Start your universe"}</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {mode === "sign-in" ? "Sign in to pick up where you left off." : "One account for every movie, series, and anime on your radar."}
          </p>

          <div className="mt-7 grid grid-cols-2 rounded-xl border border-border bg-card p-1">
            {(["sign-in", "sign-up"] as const).map((option) => (
              <button
                key={option}
                type="button"
                className={`rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors ${mode === option ? "bg-panel text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
                onClick={() => { setMode(option); setError(null); setMessage(null); }}
              >
                {option === "sign-in" ? "Sign in" : "Create account"}
              </button>
            ))}
          </div>

          <form className="mt-6 space-y-4" onSubmit={(event) => void submit(event)}>
            {mode === "sign-up" && (
              <label className="block text-sm font-medium text-muted-foreground">
                Display name <span className="font-normal text-muted-foreground">(optional)</span>
                <input className="field mt-2" value={displayName} maxLength={80} autoComplete="nickname" placeholder="What should we call you?" onChange={(event) => setDisplayName(event.target.value)} />
              </label>
            )}
            <label className="block text-sm font-medium text-muted-foreground">
              Email address
              <input className="field mt-2" type="email" required value={email} autoComplete="email" placeholder="you@example.com" onChange={(event) => setEmail(event.target.value)} />
            </label>
            <label className="block text-sm font-medium text-muted-foreground">
              Password
              <input className="field mt-2" type="password" required minLength={8} value={password} autoComplete={mode === "sign-in" ? "current-password" : "new-password"} placeholder="At least 8 characters" onChange={(event) => setPassword(event.target.value)} />
            </label>
            {error && <p className="rounded-xl border border-rose-400/20 bg-rose-400/8 p-3 text-sm text-rose-200" role="alert">{error}</p>}
            {message && <p className="rounded-xl border border-emerald-400/20 bg-emerald-400/8 p-3 text-sm text-emerald-200" role="status">{message}</p>}
            <button className="button-primary w-full py-3" disabled={pending}>
              {pending ? "One moment…" : mode === "sign-in" ? "Sign in to Cine-Verse" : "Create my account"}
            </button>
          </form>
          <p className="mt-6 text-center text-xs leading-relaxed text-muted-foreground">By continuing, you agree to keep exploring great stories. No ads, no tracking, no paid API surprises.</p>
        </div>
      </main>
    </div>
  );
}
