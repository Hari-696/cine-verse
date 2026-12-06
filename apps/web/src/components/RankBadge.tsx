import { RANK_LABELS, type Rank } from "@cine-verse/contracts";

const styles: Record<Rank, string> = {
  1: "border-rose-400/30 bg-rose-400/10 text-rose-200",
  2: "border-amber-400/30 bg-amber-400/10 text-amber-200",
  3: "border-violet-400/30 bg-violet-400/10 text-violet-200",
  4: "border-cyan-400/30 bg-cyan-400/10 text-cyan-200",
  5: "border-slate-400/30 bg-slate-400/10 text-slate-300",
};

export function RankBadge({ rank, compact = false }: { rank: Rank; compact?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold tracking-wide ${styles[rank]}`}>
      <span>R{rank}</span>
      {!compact && <span className="font-medium">{RANK_LABELS[rank]}</span>}
    </span>
  );
}
