import { useAuth } from "../hooks/useAuth";
import { LoadingScreen } from "../components/LoadingScreen";
import { AuthPrimitives } from "../components/AuthPrimitives";

export function AuthPage() {
  const { session, loading } = useAuth();
  if (loading) return <LoadingScreen label="Restoring your session…" />;
  if (session) return null;

  return (
    <AuthPrimitives />
  );
}