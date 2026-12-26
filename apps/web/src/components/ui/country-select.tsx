"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AppInput } from "@/components/ui/app-input";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface Country {
  code: string;
  name: string;
  flag: string;
}

interface CountrySelectProps {
  id?: string;
  value: string | null;
  onValueChange: (code: string, country: Country) => void;
  placeholder?: string;
  label?: string;
  showName?: boolean;
  className?: string;
  disabled?: boolean;
}

const CODES_URL = "https://flagcdn.com/en/codes.json";

/** Minimal flag + country entry. flagcdn.com codes.json maps ISO code → name. */
async function fetchCountries(): Promise<Country[]> {
  const res = await fetch(CODES_URL, { cache: "force-cache" });
  if (!res.ok) throw new Error("Failed to load country catalog");
  const raw: Record<string, string> = await res.json();
  return Object.entries(raw)
    .map(([code, name]) => ({ code: code.toUpperCase(), name, flag: `https://flagcdn.com/w40/${code.toLowerCase()}.svg` }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function CountrySelect({
  id,
  value,
  onValueChange,
  placeholder = "Select your country",
  label = "Country",
  showName = false,
  className,
  disabled = false,
}: CountrySelectProps) {
  const [countries, setCountries] = useState<Country[]>([]);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    fetchCountries()
      .then((list) => { if (!cancelled) setCountries(list); })
      .catch((reason) => { if (!cancelled) setError(reason instanceof Error ? reason.message : "Unable to load countries"); });
    return () => { cancelled = true; };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return countries.slice(0, 40);
    return countries.filter((c) => c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q));
  }, [countries, query]);

  const selected = useMemo(() => countries.find((c) => c.code === value), [countries, value]);

  const handleSelect = useCallback(
    (country: Country) => {
      onValueChange(country.code, country);
      setQuery("");
      setOpen(false);
    },
    [onValueChange],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter" && filtered[0]) {
        e.preventDefault();
        handleSelect(filtered[0]);
      }
    },
    [filtered, handleSelect],
  );

  const showLabel = showName && selected ? selected.name : placeholder;

  return (
    <div className={cn("flex flex-col gap-2 w-full", className)}>
      {label && (
        <label
          className="text-sm font-medium leading-none text-foreground"
          htmlFor={id ?? "country-select-trigger"}
        >
          {label}
        </label>
      )}
      <Dialog>
        <DialogTrigger asChild>
          <button
            id={id ?? "country-select-trigger"}
            type="button"
            data-slot="country-select"
            aria-label={label}
            aria-expanded={open}
            aria-haspopup="listbox"
            disabled={disabled}
            className={cn(
              "inline-flex w-full items-center gap-2 justify-between rounded-lg border border-border bg-muted px-3 py-2 text-sm font-medium text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none",
              "h-10",
              open && "border-primary",
            )}
          >
            <span className="flex items-center gap-2 min-w-0">
              {selected && (
                <img
                  src={selected.flag}
                  alt=""
                  className="h-5 w-5 shrink-0 rounded-sm border border-border/50"
                  aria-hidden="true"
                  loading="lazy"
                  onError={(e) => { (e.target as HTMLImageElement).className = "h-5 w-5 shrink-0 rounded-sm hidden"; }}
                />
              )}
              <span className="truncate text-sm leading-none text-foreground">
                {showLabel}
              </span>
            </span>
            <span className="shrink-0 text-muted-foreground">▼</span>
          </button>
        </DialogTrigger>
        <DialogContent className="p-0 max-h-[90vh] w-full sm:w-[420px]">
          <DialogHeader>
            <DialogTitle>Select country</DialogTitle>
            <DialogDescription>Choose your region for watch provider availability.</DialogDescription>
          </DialogHeader>
          <div className="border-t border-border p-3">
            <AppInput
              id="country-search"
              placeholder="Search by name or code (e.g. IN, US)"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              ref={inputRef}
              className="w-full h-10 text-sm"
              autoFocus
            />
          </div>
          <div className="max-h-[40vh] overflow-y-auto">
            {error ? (
              <div className="p-3 text-xs text-destructive text-center">{error}</div>
            ) : countries.length === 0 ? (
              <div className="p-3 text-xs text-muted-foreground text-center">Loading countries…</div>
            ) : filtered.length === 0 ? (
              <div className="p-3 text-xs text-muted-foreground text-center">No countries match "{query}".</div>
            ) : (
              <ul role="listbox" aria-label="Countries">
                {filtered.map((country) => {
                  const isSelected = country.code === value;
                  return (
                    <li
                      key={country.code}
                      role="option"
                      aria-selected={isSelected}
                      className={cn(
                        "flex items-center gap-3 px-3 py-2.5 text-sm cursor-pointer select-none transition-colors",
                        isSelected ? "bg-accent text-accent-foreground" : "text-foreground hover:bg-accent hover:text-accent-foreground",
                      )}
                      onPointerDown={() => handleSelect(country)}
                    >
                      <img
                        src={country.flag}
                        alt=""
                        className="h-5 w-5 shrink-0 rounded-sm border border-border/50"
                        aria-hidden="true"
                        loading="lazy"
                      />
                      <span className="truncate min-w-0">{country.name}</span>
                      <span className="ml-auto text-xs text-muted-foreground font-mono tabular-nums">{country.code}</span>
                      {isSelected && <X className="h-4 w-4 shrink-0 text-accent-foreground" aria-hidden="true" />}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          <DialogClose asChild>
            <button type="button" className="absolute right-3 top-3 inline-flex h-10 w-10 items-center justify-center rounded-lg text-foreground opacity-80 ring-offset-background transition-opacity hover:bg-accent hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none">
              <X className="h-5 w-5" aria-hidden="true" />
              <span className="sr-only">Close</span>
            </button>
          </DialogClose>
        </DialogContent>
      </Dialog>
      {showName && selected && (
        <p className="text-xs text-muted-foreground">{selected.name}</p>
      )}
    </div>
  );
}
