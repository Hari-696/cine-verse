import { RANK_COLORS, RANK_LABELS, type Rank } from "@cine-verse/contracts";
import { cn } from "@/lib/utils";

export function RankBadge({ rank, compact = false }: { rank: Rank; compact?: boolean }) {
  const { badge, dot } = RANK_COLORS[rank];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold tracking-wide",
        badge,
      )}
    >
      <span className={cn("flex items-center justify-center rounded-full px-1.5", dot)}>
        R{rank}
      </span>
      {!compact && <span className="font-medium">{RANK_LABELS[rank]}</span>}
    </span>
  );
}
