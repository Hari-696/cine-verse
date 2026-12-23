"use client";

import { useEffect } from "react";
import { MotionBreadcrumb } from "../components/ui/motion-breadcrumb";
import { BarChart } from "lucide-react";

export function AnalyticsPage() {
  useEffect(() => {
    // Analytics page renders client-side after initial data load
    // (server-side data is provided by TanStack Query via the globe)
    return;
  }, []);

  const breadcrumbItems = [
    {
      label: "Analytics",
      href: "/analytics",
      icon: <BarChart className="h-3.5 w-3.5" />,
    },
  ];

  return (
    <div className="min-h-screen bg-background p-8 sm:p-12">
      {/* Motion Breadcrumb */}
      <div className="mx-auto max-w-[1480px] px-4 sm:px-6 lg:px-8 pb-4">
        <MotionBreadcrumb items={breadcrumbItems} maxVisibleItems={5} />
      </div>

      <h1 className="text-4xl font-black tracking-tight mb-6">
        Analytics
      </h1>
      <p className="text-lg text-muted-foreground mb-8">
        Analytics dashboard coming soon. This page will show visualization of
        watchlist trends, rating distributions, and engagement metrics.
      </p>
      <div className="grid grid-cols-2 gap-6">
        <div>
          <h2 className="font-medium text-background mb-4">Watchlist Stats</h2>
          <p className="text-muted-foreground">Total titles: --</p>
          <p className="text-muted-foreground">Average rating: --</p>
        </div>
        <div>
          <h2 className="font-medium text-background mb-4">Engagement</h2>
          <p className="text-muted-foreground">Most watched: --</p>
          <p className="text-muted-foreground">Genre distribution: --</p>
        </div>
      </div>
    </div>
  );
}