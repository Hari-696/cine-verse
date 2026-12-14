"use client";

import { Combobox } from "@base-ui/react/combobox";
import { forwardRef, useCallback, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";

const {
  Root,
  Trigger,
  Clear,
  Icon,
  Item,
  Portal,
  Positioner,
  Popup,
  List,
  Empty,
} = Combobox;

export interface AppComboboxProps {
  items: { label: string; value: string }[];
  value: string | null;
  onValueChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  searchable?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}

export const AppCombobox = forwardRef<HTMLSpanElement, AppComboboxProps>(
  (
    {
      items = [],
      value,
      onValueChange,
      placeholder = "Select",
      searchPlaceholder = "Search…",
      searchable = true,
      disabled = false,
      ariaLabel,
      className,
    },
    ref,
  ) => {
    const [searchValue, setSearchValue] = useState("");
    const inputRef = useRef<HTMLInputElement>(null);

    const filteredItems = useMemo(
      () =>
        items.filter((item) =>
          item.label.toLowerCase().includes(searchValue.toLowerCase()),
        ),
      [items, searchValue],
    );

    const handleValueChange = useCallback(
      (next: string | null) => {
        setSearchValue(next ?? "");
        if (next !== null) onValueChange(next);
      },
      [onValueChange],
    );

    const selectedItem = useMemo(
      () => items.find((item) => item.value === value),
      [value, items],
    );

    return (
      <span ref={ref} className={cn("inline-block w-full", className)}>
        <Root
          value={value ?? ""}
          onValueChange={handleValueChange}
          disabled={disabled}
        >
          {/* Closed trigger matches the .field text input exactly: same height, padding, border, radius, and surface */}
          <Trigger
            disabled={disabled}
            aria-label={ariaLabel}
            className={cn(
              "inline-flex w-full items-center justify-between gap-2 h-10 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900/80 px-3 py-2 text-sm leading-none text-zinc-900 dark:text-zinc-100 transition-colors focus:outline-none focus:ring-1 focus:ring-zinc-500 dark:focus:ring-zinc-400 focus:border-zinc-500 dark:focus:border-zinc-700 disabled:opacity-60",
            )}
          >
            <span className="min-w-0 truncate">
              {selectedItem ? selectedItem.label : placeholder}
            </span>
            {searchable && value !== null && (
              <Clear onClick={(event) => {
                event.stopPropagation();
                setSearchValue("");
                handleValueChange(null);
              }}>
                <button type="button" className="flex h-5 w-5 items-center justify-center">
                  <svg
                    className="w-3 h-3 text-zinc-950 dark:text-zinc-50"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path d="M18 6L6 18M6 6l12 12" />
                  </svg>
                </button>
              </Clear>
            )}
            <Icon className="shrink-0">
              <svg
                className="w-4 h-4 text-zinc-950 dark:text-zinc-50"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M19 9l-7 7-7-7" />
              </svg>
            </Icon>
          </Trigger>

          <Portal>
            <Positioner className="z-50">
              <Popup
                className="w-[var(--anchor-width)] min-w-[var(--anchor-width)] max-h-[280px] relative rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white text-zinc-950 dark:bg-zinc-950 dark:text-zinc-50 p-1 shadow-xl outline-none"
              >
                {/* Search input lives only inside the open popup, not duplicated in the trigger */}
                {searchable && (
                  <div className="px-2 py-1">
                    <input
                      ref={inputRef}
                      className="w-full bg-transparent border-0 p-1.5 outline-none focus:ring-0 text-sm text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-500 dark:placeholder:text-zinc-400/70"
                      placeholder={searchPlaceholder}
                      value={searchValue}
                      onChange={(event) =>
                        setSearchValue(event.target.value)
                      }
                      onFocus={(event) => {
                        event.currentTarget.select();
                      }}
                      autoFocus
                    />
                  </div>
                )}
                <List
                  className="max-h-[240px] overflow-y-auto [&::-webkit-scrollbar]:hidden [scrollbar-width:none]"
                >
                  {filteredItems.length === 0 && (
                    <Empty className="cursor-default select-none px-2 py-1.5 rounded-lg text-sm text-zinc-950 dark:text-zinc-50">
                      No results
                    </Empty>
                  )}
                  {filteredItems.map((item) => (
                    <Item
                      key={item.value}
                      value={item.value}
                      className={cn(
                        "cursor-pointer select-none flex items-center gap-2 px-2 py-1.5 rounded-lg text-sm",
                        item.value === value
                          ? "bg-zinc-100 text-zinc-950 dark:bg-zinc-800 dark:text-white"
                          : "text-zinc-950 dark:text-zinc-50 hover:bg-zinc-100 dark:hover:bg-zinc-800 data-[highlighted]:bg-zinc-100 data-[highlighted]:text-zinc-950 dark:data-[highlighted]:bg-zinc-800 dark:data-[highlighted]:text-white",
                      )}
                      onClick={() => {
                        handleValueChange(item.value);
                      }}
                    >
                      <span className="min-w-0 truncate">{item.label}</span>
                      {item.value === value && (
                        <svg
                          className="w-4 h-4 shrink-0 text-zinc-950 dark:text-zinc-50 ml-auto"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                        >
                          <path d="M20 6L9 17l-5-5" />
                        </svg>
                      )}
                    </Item>
                  ))}
                </List>
              </Popup>
            </Positioner>
          </Portal>
        </Root>
      </span>
    );
  },
);

AppCombobox.displayName = "AppCombobox";
