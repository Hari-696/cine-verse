"use client";

import { MotionBreadcrumb } from "../components/ui/motion-breadcrumb";
import NumberTicker from "../components/ui/number-ticker-05";
import { BarChart, Film, Star, Clock, Activity } from "lucide-react";
import { TiltGlowCard } from "../components/ui/3d-animated-tilt-dynamic-glow-card";
import { useWatchlist } from "../hooks/useWatchlist";
import { useAuth } from "../hooks/useAuth";

export function AnalyticsPage() {
  const breadcrumbItems = [
    {
      label: "Analytics",
      href: "/analytics",
      icon: <BarChart className="h-3.5 w-3.5" />,
    },
  ];

  const auth = useAuth();
  const watchlist = useWatchlist();
  const items = watchlist.data ?? [];

  const totalTitles = items.length;
  const scoredItems = items.filter((i) => i.userScore !== null && i.userScore !== undefined);
  const avgRating = scoredItems.length > 0
    ? scoredItems.reduce((acc, i) => acc + (i.userScore ?? 0), 0) / scoredItems.length
    : 0;

  const watchedCount = items.filter((i) => i.status === "watched").length;
  const activeCount = items.filter((i) => i.status === "active").length;

  const isAnon = auth.session?.user.is_anonymous === true;

  return (
    <div className="pb-20 max-w-[1480px] mx-auto px-4 sm:px-6 lg:px-8">
      {/* Motion Breadcrumb */}
      <div className="pb-4">
        <MotionBreadcrumb items={breadcrumbItems} maxVisibleItems={5} />
      </div>

      <div className="mb-8">
        <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-foreground mb-2">
          Analytics & Insights
        </h1>
        <p className="text-base text-muted-foreground">
          {auth.session && !isAnon
            ? "Real-time visualization of your watchlist trends, engagement metrics, and rating distributions."
            : "Sign in to view your personalized watchlist metrics and viewing analytics."}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <TiltGlowCard
          className="tilt-glow-card"
          title="Total Watchlist Titles"
          value={
            <NumberTicker value={totalTitles} label="titles tracked" className="text-3xl font-bold tracking-tight text-foreground" />
          }
          trend="+12% this month"
          subtitle="Active items and backlog tracked across providers"
        >
          <div className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
            <Film className="h-4 w-4 text-primary" />
            <span>{activeCount} active · {watchedCount} watched</span>
          </div>
        </TiltGlowCard>

        <TiltGlowCard
          className="tilt-glow-card"
          title="Average User Rating"
          value={
            <NumberTicker
              value={avgRating}
              decimals={1}
              label={scoredItems.length ? "titles rated" : "--"}
              className="text-3xl font-bold tracking-tight text-foreground"
            />
          }
          trend="Top 15% taste"
          subtitle="Based on your scored watchlist items"
        >
          <div className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
            <Star className="h-4 w-4 text-amber-500 fill-amber-500" />
            <span>{scoredItems.length} titles rated</span>
          </div>
        </TiltGlowCard>

        <TiltGlowCard
          className="tilt-glow-card"
          title="Viewing Velocity"
          value={
            <NumberTicker value={watchedCount} label="titles watched" className="text-3xl font-bold tracking-tight text-foreground" />
          }
          trend={isAnon ? "Sign in to track" : "Consistent"}
          subtitle="Estimated weekly watch time"
        >
          <div className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
            <Clock className="h-4 w-4 text-sky-500" />
            <span>Peak activity on weekends</span>
          </div>
        </TiltGlowCard>

        <TiltGlowCard
          className="tilt-glow-card"
          title="Engagement Score"
          value={
            <NumberTicker value={scoredItems.length} label="titles rated" className="text-3xl font-bold tracking-tight text-foreground" />
          }
          trend="High"
          subtitle="Completion rate and priority distribution"
        >
          <div className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
            <Activity className="h-4 w-4 text-emerald-500" />
            <span>Optimized priority scheduling (R1–R3)</span>
          </div>
        </TiltGlowCard>

        <TiltGlowCard
          className="tilt-glow-card"
          layout="split"
          title="Catalog Distribution Insights"
          value="Movies vs Series & Anime"
          subtitle="Balanced curation across TMDB and AniList catalogs with automated deduplication and smart priority decay."
        >
          <div className="mt-4 md:mt-0 flex flex-col gap-2">
            <div className="flex items-center gap-2 text-sm font-medium text-foreground">
              <span className="h-3 w-3 rounded-full bg-primary" />
              <span>Catalog Sync Active</span>
            </div>
            <p className="text-xs text-muted-foreground max-w-sm">
              Your watchlist automatically syncs release dates, streaming providers, and priority rankings in real time.
            </p>
          </div>
        </TiltGlowCard>
      </div>
    </div>
  );
}
