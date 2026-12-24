import { Link } from "react-router-dom";

export function NotFoundPage() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 py-12 text-center">
      <p className="text-xs font-bold uppercase tracking-[0.24em] text-primary">
        404
      </p>
      <h1 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">
        Page not found
      </h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">
        The page you&apos;re looking for doesn&apos;t exist or has been moved.
      </p>
      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <Link to="/" className="button-primary text-sm">
          Back to Globe
        </Link>
        <Link to="/browse" className="button-secondary text-sm">
          Browse titles
        </Link>
      </div>
    </div>
  );
}
