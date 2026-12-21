import { RANK_DEFINITIONS } from "@cine-verse/contracts";
import { RankBadge } from "../components/RankBadge";
import { useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { LoadingScreen } from "../components/LoadingScreen";
import { errorMessage } from "../lib/format";
import { supabase } from "../lib/supabase";
import { AbhinayamLogo } from "../components/AbhinayamLogo";
import { AppInput } from "../components/ui/app-input";
import { AuthPrimitives } from "../components/AuthPrimitives";

export function AuthPage() {
  const { session, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  if (loading) return <LoadingScreen label="Restoring your session…" />;
  if (session) return <Navigate to="/watchlist" replace />;

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    const from = (location.state as { from?: string } | null)?.from ?? "/watchlist";
    navigate(from, { replace: true });
  };

  const signUp = async (email: string, password: string, displayName?: string) => {
    const { data, error: signUpError } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { display_name: displayName?.trim() } },
    });
    if (signUpError) throw signUpError;
    if (!data.session) {
      navigate("/auth", { replace: true });
      return;
    }
    navigate("/onboarding", { replace: true });
  };

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  return (
    <AuthPrimitives
      onSignIn={signIn}
      onSignUp={signUp}
      onSignOut={signOut}
    />
  );
}