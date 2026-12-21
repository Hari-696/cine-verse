"use client";

import { cn } from "@/lib/utils";
import { Empty, EmptyContent, EmptyHeader, EmptyTitle, EmptyDescription, EmptyMedia } from "@/components/ui/empty";

interface AppEmptyStateProps {
  title: string;
  description: string;
  icon?: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  retry?: string;
  onRetry?: () => void;
}

export function AppEmptyState({
  title,
  description,
  icon: IconComponent,
  retry,
  onRetry,
}: AppEmptyStateProps) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
      <Empty>
        {IconComponent && (
          <EmptyMedia variant="icon">
            <IconComponent className="h-12 w-12" />
          </EmptyMedia>
        )}
        <EmptyHeader>
          <h2 className="text-2xl font-bold tracking-tight">{title}</h2>
        </EmptyHeader>
        <EmptyDescription>{description}</EmptyDescription>
        {retry && onRetry && (
          <EmptyContent>
            <button
              className="button-primary"
              onClick={onRetry}
            >
              {retry}
            </button>
          </EmptyContent>
        )}
      </Empty>
    </div>
  );
}