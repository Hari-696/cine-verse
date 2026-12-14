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
  RANK_COLORS,
  RANK_DEFINITIONS,
  RANKS,
  type Rank,
  type WatchlistItemDTO,
} from "@cine-verse/contracts";
import { cn } from "@/lib/utils";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { useRankSettings } from "../hooks/useProfile";
import { useWatchlistAction } from "../hooks/useWatchlist";
import { errorMessage } from "../lib/format";
import { Poster } from "./Poster";

interface WatchlistKanbanProps {
  items: WatchlistItemDTO[];
  onRankChange?: (mediaId: string, rank: Rank) => void;
}

const KIND_LABELS: Record<WatchlistItemDTO["media"]["kind"], string> = {
  movie: "Movie",
  tv: "TV",
  anime: "Anime",
};

function KanbanCard({
  item,
}: {
  item: WatchlistItemDTO;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: item.id,
    data: { rank: item.rank },
  });

  const setCombinedRef = useCallback(
    (node: HTMLDivElement | null) => {
      setNodeRef(node);
    },
    [setNodeRef],
  );

  return (
    <div
      ref={setCombinedRef}
      className="group relative mb-2 min-w-0"
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.4 : 1,
      }}
      {...attributes}
      {...(listeners ?? {})}
    >
      <article
        className="panel p-2 overflow-hidden relative"
        onPointerDown={(event) => {
          if (
            event.target instanceof Element &&
            event.target.closest("a, button, input, select")
          ) {
            event.stopPropagation();
          }
        }}
      >
        <div className="absolute inset-x-0 top-0 h-[2px] bg-[var(--border)]" />
        <div className="flex items-start gap-2">
          <div className="shrink-0">
            <span
              ref={setActivatorNodeRef}
              className="cursor-grab rounded-md px-1 py-0.5 text-[10px] text-muted-foreground/50 hover:text-foreground hover:bg-muted active:cursor-grabbing"
              title="Drag to change priority"
              aria-hidden="true"
            >
              ⠿
            </span>
          </div>
          <Link
            to={`/title/${item.mediaId}`}
            className="block shrink-0"
            onPointerDown={(event) => event.stopPropagation()}
          >
            <Poster
              title={item.media.title}
              url={item.media.posterUrl}
              className="aspect-[2/3] w-11 shrink-0 rounded-md object-cover"
            />
          </Link>
          <div className="min-w-0 flex-1">
            <Link
              to={`/title/${item.mediaId}`}
              className="text-sm font-medium leading-snug line-clamp-2 hover:text-accent-bright"
              onPointerDown={(event) => event.stopPropagation()}
              title={item.media.title}
            >
              {item.media.title}
            </Link>
            <span className="mt-1 text-[10px] font-mono text-muted-foreground">
              {KIND_LABELS[item.media.kind]}
            </span>
          </div>
        </div>
      </article>
    </div>
  );
}

function RankColumn({
  rank,
  items,
}: {
  rank: Rank;
  items: WatchlistItemDTO[];
}) {
  const { isOver, setNodeRef } = useDroppable({
    id: `rank-${rank}`,
    data: { rank },
  });
  const definition = RANK_DEFINITIONS.find((entry) => entry.rank === rank)!;

  return (
    <section
      ref={setNodeRef}
      className={`min-w-0 flex flex-col rounded-2xl border p-2 transition-colors ${
        isOver ? "border-accent/70 bg-accent/10" : "border-border bg-muted/70"
      }`}
      aria-labelledby={`kanban-rank-${rank}-heading`}
    >
      <div className="mb-2 flex items-center justify-between gap-2 border-b border-border pb-1">
        <div className="min-w-0">
          <div className="flex items-center gap-1">
            <span
              className={cn(
                "flex items-center justify-center rounded-full px-1.5 text-xs font-bold",
                RANK_COLORS[rank].dot,
              )}
            >
              R{rank}
            </span>
            <span
              className="text-[10px] text-muted-foreground truncate"
              title={definition.label}
            >
              {definition.label}
            </span>
          </div>
          <p className="mt-0.5 text-[10px] text-muted-foreground">
            {rank === 5 ? "Never decays" : `${definition.defaultDecayDays}-day default`}
          </p>
        </div>
        <span
          className={cn(
            "shrink-0 rounded-full border border-border px-2 py-0.5 text-[10px] font-semibold",
            RANK_COLORS[rank].badge,
          )}
        >
          {items.length}
        </span>
      </div>
      <SortableContext
        items={items.map((item) => item.id)}
        strategy={verticalListSortingStrategy}
      >
        <div className="flex flex-1 flex-col gap-2">
          {items.map((item) => (
            <KanbanCard key={item.id} item={item} />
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

export function WatchlistKanban({
  items,
  onRankChange,
}: WatchlistKanbanProps) {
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
    if (
      !Number.isInteger(activeRank) ||
      !Number.isInteger(overRank) ||
      activeRank === overRank
    ) {
      return;
    }

    const item = items.find((candidate) => candidate.id === String(event.active.id));
    if (!item) return;

    const targetRank = overRank as Rank;
    const queryKey = ["watchlist", userId] as const;
    const snapshot = queryClient.getQueryData<WatchlistItemDTO[]>(queryKey);
    const now = new Date();
    const configuredDays = rankSettings.data?.find(
      (setting) => setting.rank === targetRank,
    )?.decayDays;
    const days = targetRank === 5 ? null : configuredDays ?? defaultDecayDaysFor(targetRank);
    const dueAt = days === null ? null : new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString();

    // Optimistic update.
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

    // When an onRankChange callback is provided (tests), use it instead of the
    // RPC so the caller owns persistence.
    if (onRankChange) {
      onRankChange(item.mediaId, targetRank);
      return;
    }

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
        <div className="w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {RANKS.map((rank) => (
            <RankColumn
              key={rank}
              rank={rank}
              items={items.filter((item) => item.rank === rank)}
            />
          ))}
        </div>
        <DragOverlay>
          {activeItem ? <KanbanCard item={activeItem} /> : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
}

WatchlistKanban.displayName = "WatchlistKanban";
