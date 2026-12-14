import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  defaultDecayDaysFor,
  RANK_DEFINITIONS,
  RANKS,
  type Rank,
  type WatchlistItemDTO,
} from "@cine-verse/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { useAuth } from "../hooks/useAuth";
import { useRankSettings } from "../hooks/useProfile";
import { useWatchlistAction } from "../hooks/useWatchlist";
import { errorMessage } from "../lib/format";
import { WatchlistCard } from "./WatchlistCard";

interface WatchlistKanbanProps {
  items: WatchlistItemDTO[];
  compact: boolean;
}

function SortableWatchlistCard({ item, compact }: { item: WatchlistItemDTO; compact: boolean }) {
  const {
    attributes,
    isDragging,
    listeners,
    setActivatorNodeRef,
    setNodeRef,
    transform,
    transition,
  } = useSortable({
    id: item.id,
    data: { rank: item.rank },
  });

  const setCombinedRef = useCallback((node: HTMLDivElement | null) => {
    setNodeRef(node);
    setActivatorNodeRef(node);
  }, [setActivatorNodeRef, setNodeRef]);

  const dragHandle = (
    <span
      className="cursor-grab rounded-md px-1.5 py-0.5 text-sm leading-none text-muted-foreground-foreground hover:bg-muted hover:text-foreground active:cursor-grabbing"
      title="Drag to change priority"
      aria-hidden="true"
    >
      ⠿
    </span>
  );

  return (
    <div
      ref={setCombinedRef}
      className="cursor-grab rounded-[1.25rem] active:cursor-grabbing"
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.35 : 1,
      }}
      {...attributes}
      {...(listeners ?? {})}
    >
      <WatchlistCard item={item} compact={compact} dragHandle={dragHandle} />
    </div>
  );
}

function RankColumn({
  rank,
  items,
  compact,
}: {
  rank: Rank;
  items: WatchlistItemDTO[];
  compact: boolean;
}) {
  const { isOver, setNodeRef } = useDroppable({
    id: `rank-${rank}`,
    data: { rank },
  });
  const definition = RANK_DEFINITIONS.find((entry) => entry.rank === rank)!;

  return (
    <section
      ref={setNodeRef}
      className={`flex min-h-[22rem] min-w-[17rem] flex-col rounded-2xl border p-3 transition-colors ${
        isOver ? "border-accent/70 bg-accent/10" : "border-border bg-muted/70"
      }`}
      aria-labelledby={`kanban-rank-${rank}-heading`}
    >
      <div className="mb-3 flex items-center justify-between gap-2 border-b border-border pb-3">
        <div className="min-w-0">
          <h2 id={`kanban-rank-${rank}-heading`} className="truncate text-sm font-bold">
            R{rank} · {definition.label}
          </h2>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {rank === 5 ? "Never decays" : `${definition.defaultDecayDays}-day default`}
          </p>
        </div>
        <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
          {items.length}
        </span>
      </div>
      <SortableContext
        items={items.map((item) => item.id)}
        strategy={verticalListSortingStrategy}
      >
        <div className="flex flex-1 flex-col gap-3">
          {items.map((item) => (
            <SortableWatchlistCard key={item.id} item={item} compact={compact} />
          ))}
          {items.length === 0 && (
            <div className="flex min-h-32 items-center justify-center rounded-xl border border-dashed border-border px-3 text-center text-xs text-muted-foreground">
              Drop a title here
            </div>
          )}
        </div>
      </SortableContext>
    </section>
  );
}

export function WatchlistKanban({ items, compact }: WatchlistKanbanProps) {
  const queryClient = useQueryClient();
  const userId = useAuth().session?.user.id;
  const rankSettings = useRankSettings();
  const action = useWatchlistAction();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const activeItem = activeId ? items.find((item) => item.id === activeId) : undefined;

  function handleDragStart(event: DragStartEvent) {
    setError(null);
    setActiveId(String(event.active.id));
  }

  async function handleDragEnd(event: DragEndEvent) {
    setActiveId(null);
    if (!event.over) return;

    const activeRank = Number(event.active.data.current?.rank);
    const overRank = Number(event.over.data.current?.rank);
    if (!Number.isInteger(activeRank) || !Number.isInteger(overRank) || activeRank === overRank) {
      return;
    }

    const item = items.find((candidate) => candidate.id === String(event.active.id));
    if (!item) return;

    const targetRank = overRank as Rank;
    const queryKey = ["watchlist", userId] as const;
    const snapshot = queryClient.getQueryData<WatchlistItemDTO[]>(queryKey);
    const now = new Date();
    const configuredDays = rankSettings.data?.find((setting) => setting.rank === targetRank)?.decayDays;
    const days = targetRank === 5 ? null : configuredDays ?? defaultDecayDaysFor(targetRank);
    const dueAt = days === null
      ? null
      : new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString();

    queryClient.setQueryData<WatchlistItemDTO[]>(queryKey, (current) =>
      current?.map((candidate) =>
        candidate.id === item.id
          ? {
              ...candidate,
              rank: targetRank,
              rankEnteredAt: now.toISOString(),
              decayDays: days,
              decayDueAt: dueAt,
            }
          : candidate,
      ),
    );

    try {
      await action.mutateAsync({ type: "rank", mediaId: item.mediaId, rank: targetRank });
    } catch (reason) {
      queryClient.setQueryData(queryKey, snapshot);
      setError(errorMessage(reason));
    }
  }

  return (
    <div>
      {error && (
        <div className="mb-4 rounded-xl border border-rose-400/20 bg-rose-400/5 px-4 py-3 text-xs text-rose-200" role="alert">
          {error}
        </div>
      )}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragCancel={() => setActiveId(null)}
        onDragEnd={(event) => void handleDragEnd(event)}
      >
        <div className="grid auto-cols-[minmax(17rem,1fr)] grid-flow-col gap-4 overflow-x-auto pb-4">
          {RANKS.map((rank) => (
            <RankColumn
              key={rank}
              rank={rank}
              items={items.filter((item) => item.rank === rank)}
              compact={compact}
            />
          ))}
        </div>
        <DragOverlay>
          {activeItem ? <WatchlistCard item={activeItem} compact={compact} overlay /> : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
}
