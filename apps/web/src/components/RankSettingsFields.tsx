import {
  DECAY_RANKS,
  MAX_DECAY_DAYS,
  MIN_DECAY_DAYS,
  RANK_LABELS,
  type DecayRank,
} from "@cine-verse/contracts";
import { RankBadge } from "./RankBadge";
import { AppInput } from "./ui/app-input";

export type RankDecayValues = Record<DecayRank, number>;

export function RankSettingsFields({
  values,
  onChange,
  disabled = false,
}: {
  values: RankDecayValues;
  onChange: (rank: DecayRank, days: number) => void;
  disabled?: boolean;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {DECAY_RANKS.map((rank) => (
        <label
          key={rank}
          htmlFor={`rank-decay-${rank}`}
          className="rounded-xl border border-line bg-[#0d101b] p-4"
        >
          <span className="mb-3 flex items-center justify-between gap-2">
            <RankBadge rank={rank} compact />
            <span className="text-xs font-medium text-soft"> — {RANK_LABELS[rank]}</span>
          </span>
          <span className="flex items-center gap-2">
            <AppInput
              id={`rank-decay-${rank}`}
              type="number"
              min={MIN_DECAY_DAYS}
              max={MAX_DECAY_DAYS}
              inputMode="numeric"
              value={values[rank]}
              disabled={disabled}
              onChange={(event) => onChange(rank, event.target.valueAsNumber)}
              aria-label={`${RANK_LABELS[rank]} decay days`}
            />
            <span className="shrink-0 text-sm text-muted-foreground">&nbsp;days</span>
          </span>
        </label>
      ))}
      <div className="rounded-xl border border-dashed border-line bg-[#0d101b]/50 p-4 sm:col-span-2">
        <div className="flex items-center gap-3">
          <RankBadge rank={5} compact />
          <div>
            <p className="text-sm font-semibold text-soft">Backlog / Maybe</p>
            <p className="mt-0.5 text-xs text-muted-foreground">The floor. Items here never decay.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
