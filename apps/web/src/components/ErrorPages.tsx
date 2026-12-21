"use client";

import { cn } from "@/lib/utils";
import { Navigate, useLocation } from "react-router-dom";
import { useEffect } from "react";

export function ErrorPages() {
  const location = useLocation();

  // Log error to console for debugging
  useEffect(() => {
    console.error("Error page visited, pathname:", location.pathname);
  }, [location]);

  // Render 404 page when on the does-not-exist-404 route
  if (location.pathname === "/does-not-exist-404") {
    const { msg } = location.state ?? {};
    return (
      <div className="min-h-screen flex flex-col items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
        <h2 className="text-4xl font-black tracking-tight mb-4">404 — Page Not Found</h2>
        <p className="text-lg text-muted-foreground mb-8">
          The page you're looking for{" "}
          {msg ? `("${msg}")` : ""}
          doesn't exist or has been removed.
        </p>
        <div className="flex gap-3">
          <button
            className="button-primary"
            onClick={() => window.location.pathname === "/auth"
              ? "/auth" : window.location.pathname}
          >
            Go Home
          </button>
          <button
            className="button-secondary"
            onClick={() => window.location.pathname === "/watchlist"
              ? "/watchlist" : window.location.pathname}
          >
            Watchlist
          </button>
        </div>
      </div>
    );
  }

  // For any other unknown route, redirect to 404
  return null;
}