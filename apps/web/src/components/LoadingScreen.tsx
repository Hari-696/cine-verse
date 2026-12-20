export function LoadingScreen({ label = "Loading your corner of the universe…" }: { label?: string }) {
  return (
    <div className="app-background flex min-h-screen items-center justify-center px-6">
      <div className="text-center" role="status">
        <div className="mx-auto mb-5 h-10 w-10 animate-spin rounded-full border-2 border-line border-t-accent" />
        <p className="text-sm text-muted-foreground">{label}</p>
      </div>
    </div>
  );
}
