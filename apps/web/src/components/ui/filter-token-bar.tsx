"use client";

import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { AppInput } from "@/components/ui/app-input";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

/** A single filter option value (e.g. "Action" under field "Genre"). */
export interface FilterOption {
  value: string;
  label: string;
}

/** A filterable field (e.g. "Media Type", "Genre", "Minimum Rating"). */
export interface FilterFieldDef {
  key: string;
  label: string;
  /** Options for single/multi-select fields. Omitted for range fields. */
  options?: FilterOption[];
  /** Whether multiple values may be selected ("is any of"). Defaults to false. */
  multiple?: boolean;
}

/** A comparison operator (e.g. "is", "is any of", "greater than"). */
export interface FilterOperatorDef {
  key: string;
  label: string;
  /** Whether this operator supports multiple values. */
  multiple?: boolean;
}

export interface FilterSegment {
  id: string;
  field: FilterFieldDef;
  operator: FilterOperatorDef;
  values: string[];
}

export interface FilterBarProps {
  /** The currently configured filter fields. */
  fields: FilterFieldDef[];
  /** The currently configured operators. */
  operators: FilterOperatorDef[];
  /** Active filter segments: field | operator | value(s). */
  filters: FilterSegment[];
  /** Called whenever a segment's field/operator/values change. */
  onChange: (filters: FilterSegment[]) => void;
  /** Called when the user clicks "Clear" to remove all segments. */
  onClear?: () => void;
  /** Accessible label for the "Add filter" trigger. */
  addLabel?: string;
  /** Accessible label for the Clear button. */
  clearLabel?: string;
  /** Max number of segments before the "Add filter" trigger is disabled. */
  maxSegments?: number;
  className?: string;
}

export const DEFAULT_FIELDS: FilterFieldDef[] = [
  {
    key: "type",
    label: "Media Type",
    options: [
      { value: "movie", label: "Movies" },
      { value: "tv", label: "Series" },
      { value: "anime", label: "Anime" },
    ],
  },
  {
    key: "genre",
    label: "Genre",
    options: [
      { value: "28", label: "Action" },
      { value: "35", label: "Comedy" },
      { value: "18", label: "Drama" },
      { value: "27", label: "Horror" },
      { value: "878", label: "Sci-Fi" },
      { value: "10749", label: "Romance" },
      { value: "16", label: "Animation" },
      { value: "anime", label: "Anime" },
    ],
  },
  {
    key: "rating",
    label: "Minimum Rating",
    options: [
      { value: "5", label: "5+" },
      { value: "6", label: "6+" },
      { value: "7", label: "7+" },
      { value: "8", label: "8+" },
      { value: "9", label: "9+" },
    ],
  },
];

export const DEFAULT_OPERATORS: FilterOperatorDef[] = [
  { key: "is", label: "is" },
  { key: "is_any_of", label: "is any of", multiple: true },
  { key: "is_not", label: "is not" },
  { key: "greater_than", label: "greater than" },
  { key: "less_than", label: "less than" },
];

/** Default operator for a field (single-select fields use "is"). */
function defaultOperatorFor(field: FilterFieldDef, operators: FilterOperatorDef[]): FilterOperatorDef {
  return operators.find((o) => o.key === "is")!;
}

/** Initial empty segment. */
export function newSegment(fields: FilterFieldDef[], operators: FilterOperatorDef[]): FilterSegment {
  const field = fields[0];
  if (!field) throw new Error("FilterBar requires at least one field");
  return {
    id: crypto.randomUUID(),
    field,
    operator: defaultOperatorFor(field, operators),
    values: [],
  };
}

export function FilterBar({
  fields = DEFAULT_FIELDS,
  operators = DEFAULT_OPERATORS,
  filters: filtersProp,
  onChange,
  onClear,
  addLabel = "Add filter",
  clearLabel = "Clear filters",
  maxSegments = 8,
  className,
}: FilterBarProps) {
  const reduce = useReducedMotion();
  const [filters, setFilters] = useState<FilterSegment[]>(
    filtersProp.length ? filtersProp : [newSegment(fields, operators)],
  );
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [pendingId, setPendingId] = useState<string | null>(null);
  const pendingRef = useRef<string | null>(null);
  const addDisabled = filters.length >= maxSegments;

  const filteredFields = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return fields;
    return fields.filter((f) => f.label.toLowerCase().includes(q) || f.key.toLowerCase().includes(q));
  }, [fields, query]);

  const removeSegment = useCallback((id: string) => {
    setFilters((prev) => {
      const next = prev.filter((f) => f.id !== id);
      if (next.length === 0) next.push(newSegment(fields, operators));
      onChange(next);
      return next;
    });
  }, [fields, operators, onChange]);

  const updateSegment = useCallback((id: string, patch: Partial<FilterSegment>) => {
    setFilters((prev) => {
      const next = prev.map((f) => (f.id === id ? { ...f, ...patch } : f));
      onChange(next);
      return next;
    });
  }, [onChange]);

  const clearAll = useCallback(() => {
    const next = [newSegment(fields, operators)];
    setFilters(next);
    onClear?.();
    onChange(next);
  }, [fields, operators, onClear, onChange]);

  const fieldLabelFor = (key: string) => fields.find((f) => f.key === key)?.label ?? key;
  const operatorLabelFor = (key: string) => operators.find((o) => o.key === key)?.label ?? key;
  const optionLabelFor = (fieldKey: string, value: string) =>
    fields.find((f) => f.key === fieldKey)?.options?.find((o) => o.value === value)?.label ?? value;

  const handleSegmentKeyDown = useCallback(
    (e: KeyboardEvent, index: number) => {
      if (e.key === "Backspace" || e.key === "Delete") {
        e.preventDefault();
        const target = filters[index];
        if (target) removeSegment(target.id);
      }
      if (e.key === "Escape") {
        setOpen(false);
      }
    },
    [filters, removeSegment],
  );

  const triggerAriaLabel = addDisabled ? `${addLabel} (maximum ${maxSegments} filters)` : addLabel;

  return (
    <div className={cn("flex flex-col gap-2 w-full min-w-0", className)}>
      <div
        data-slot="filter-bar"
        className={cn(
          "inline-flex flex-wrap items-center gap-1.5 min-w-[1px]",
          "bg-muted/30 border border-border rounded-xl px-2 py-1.5",
          "dark:bg-muted/50 dark:border-border",
          "transition-all duration-200 ease-out",
          filters.length > 0 ? "animate-[fb-flash_0.3s_ease-out]" : "",
        )}
      >
        {filters.map((segment, index) => (
          <motion.div
            key={segment.id}
            layout
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.9 }}
            transition={reduce ? { duration: 0 } : { type: "spring", bounce: 0, duration: 0.2 }}
            className="inline-flex items-center gap-1 min-w-[1px]"
          >
            {/* Field segment */}
            <button
              type="button"
              aria-label={`Filter field: ${fieldLabelFor(segment.field.key)}`}
              data-slot="filter-segment"
              data-segment-id={segment.id}
              data-part="field"
              tabIndex={index}
              onClick={() => {
                setPendingId(segment.id);
                pendingRef.current = segment.id;
                setOpen(true);
              }}
              onKeyDown={(e) => handleSegmentKeyDown(e, index)}
              className={cn(
                "flex items-center gap-1 rounded-lg border px-2 py-1 text-sm font-medium transition-colors",
                "border-transparent bg-popover text-popover-foreground",
                "hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                "min-h-[32px] shrink-0",
              )}
            >
              <span className="truncate min-w-[40px]">{segment.field.label}</span>
              <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </button>

            {/* Operator segment */}
            <button
              type="button"
              aria-label={`Filter operator: ${operatorLabelFor(segment.operator.key)}`}
              data-slot="filter-segment"
              data-segment-id={segment.id}
              data-part="operator"
              tabIndex={index}
              onClick={() => {
                setPendingId(segment.id);
                pendingRef.current = segment.id;
                setOpen(true);
              }}
              onKeyDown={(e) => handleSegmentKeyDown(e, index)}
              className={cn(
                "flex items-center gap-1 rounded-lg border px-2 py-1 text-sm font-medium transition-colors",
                "border-transparent bg-popover text-popover-foreground",
                "hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                "min-h-[32px] shrink-0",
              )}
            >
              <span className="truncate min-w-[40px]">{segment.operator.label}</span>
              <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </button>

            {/* Value segment(s) */}
            {segment.values.map((value) => (
              <button
                key={value}
                type="button"
                aria-label={`Filter value: ${optionLabelFor(segment.field.key, value)}`}
                data-slot="filter-segment"
                data-segment-id={segment.id}
                data-part="value"
                tabIndex={index}
                onClick={() => {
                  setPendingId(segment.id);
                  pendingRef.current = segment.id;
                  setOpen(true);
                }}
                onKeyDown={(e) => handleSegmentKeyDown(e, index)}
                className={cn(
                  "flex items-center gap-1 rounded-lg border px-2 py-1 text-sm font-medium transition-colors",
                  "border-transparent bg-accent text-accent-foreground",
                  "hover:bg-accent/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                  "min-h-[32px] shrink-0",
                )}
              >
                <span className="truncate min-w-[40px]">{optionLabelFor(segment.field.key, value)}</span>
                <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </button>
            ))}
            {segment.values.length === 0 && (
              <span
                data-slot="filter-segment"
                data-segment-id={segment.id}
                data-part="value-placeholder"
                className="flex items-center rounded-lg px-2 py-1 text-sm text-muted-foreground min-h-[32px] shrink-0"
              >
                {segment.operator.multiple ? "select values…" : "select value…"}
              </span>
            )}

            {/* Remove segment button */}
            {filters.length > 1 && (
              <button
                type="button"
                aria-label="Remove filter"
                data-slot="filter-remove"
                data-segment-id={segment.id}
                tabIndex={index}
                onClick={() => removeSegment(segment.id)}
                onKeyDown={(e) => handleSegmentKeyDown(e, index)}
                className={cn(
                  "inline-flex items-center justify-center rounded-lg border px-1.5 py-1 text-sm transition-colors",
                  "border-transparent text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                  "min-w-[28px] min-h-[32px] shrink-0",
                )}
              >
                <X className="h-4 w-4" aria-hidden="true" />
                <span className="sr-only">Remove filter</span>
              </button>
            )}
          </motion.div>
        ))}

        {/* Add filter trigger */}
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label={triggerAriaLabel}
              data-slot="filter-add"
              disabled={addDisabled}
              onClick={() => {
                const nextId = crypto.randomUUID();
                const nextSegment = {
                  ...newSegment(fields, operators),
                  id: nextId,
                };
                setFilters((prev) => {
                  const next = [...prev, nextSegment];
                  onChange(next);
                  return next;
                });
                pendingRef.current = nextId;
                setPendingId(nextId);
                setOpen(true);
              }}
              className={cn(
                "inline-flex items-center justify-center rounded-lg border px-2.5 py-1 text-sm font-medium transition-colors",
                "min-h-[32px] shrink-0",
                addDisabled
                  ? "border-transparent bg-muted text-muted-foreground opacity-50 cursor-not-allowed"
                  : "border-transparent bg-popover text-popover-foreground hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
              )}
            >
              <span className="flex items-center gap-1">
                <span className="h-3.5 w-3.5 rounded-full bg-primary shrink-0" aria-hidden="true" />
                <span className="text-[10px] font-semibold leading-none uppercase tracking-[0.08em]">+ {addLabel}</span>
              </span>
            </button>
          </PopoverTrigger>
          <AnimatePresence>
            {open && pendingId && (
              <PopoverContent
                className={cn(
                  "z-[60] w-[260px] rounded-xl border border-border bg-popover p-3 shadow-lg outline-none",
                  "dark:bg-popover dark:border-border",
                )}
              >
                <AppInput
                  id="filter-search"
                  placeholder="Search fields…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") setOpen(false);
                  }}
                  className="w-full h-10 text-sm mb-2"
                  autoFocus
                />
                <div className="max-h-[44vh] overflow-y-auto [&::-webkit-scrollbar]:hidden [scrollbar-width:none] space-y-0.5">
                  {filteredFields.length === 0 ? (
                    <div className="px-2 py-1.5 rounded-lg text-xs text-muted-foreground text-center">
                      No fields match "{query}".
                    </div>
                  ) : (
                    filteredFields.map((field) => (
                      <button
                        key={field.key}
                        type="button"
                        onClick={() => {
                          updateSegment(pendingId, { field, operator: defaultOperatorFor(field, operators), values: [] });
                          setOpen(false);
                          setPendingId(null);
                        }}
                        className={cn(
                          "flex items-center justify-between w-full rounded-lg px-2.5 py-1.5 text-sm transition-colors",
                          "text-popover-foreground hover:bg-accent hover:text-accent-foreground",
                          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                          "min-h-[32px]",
                        )}
                      >
                        <span className="truncate min-w-0">{field.label}</span>
                        <X className="h-3.5 w-3.5 shrink-0 opacity-40" aria-hidden="true" />
                      </button>
                    ))
                  )}
                </div>
              </PopoverContent>
            )}
          </AnimatePresence>
        </Popover>

        {/* Clear all */}
        {filters.length > 1 && onClear && (
          <button
            type="button"
            aria-label={clearLabel}
            data-slot="filter-clear"
            onClick={clearAll}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs font-medium transition-colors",
              "border-destructive/50 bg-destructive/10 text-destructive",
              "hover:bg-destructive/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
              "min-h-[32px] shrink-0",
            )}
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            {clearLabel}
          </button>
        )}
      </div>
    </div>
  );
}

FilterBar.displayName = "FilterBar";
