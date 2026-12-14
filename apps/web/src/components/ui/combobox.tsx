"use client";

import { Combobox } from "@base-ui/react/combobox";
import { forwardRef, useCallback, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";

const {
  Root,
  Trigger,
  Input,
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
          <Trigger
            disabled={disabled}
            aria-label={ariaLabel}
            className={cn(
              "inline-flex w-full items-center justify-between gap-2 rounded-xl border border-border bg-muted px-3 py-2 text-sm leading-normal text-muted-foreground transition-colors focus:outline-none focus:ring-1 focus:ring-accent focus:border-accent/40 disabled:opacity-60",
            )}
          >
            {searchable ? (
              <Input
                ref={inputRef}
                className="w-full min-w-0 bg-transparent border-0 p-0 outline-none focus:ring-0 text-sm leading-normal"
                value={searchValue}
                onChange={(event) =>
                  setSearchValue(event.target.value)
                }
                disabled={disabled}
                placeholder={searchPlaceholder}
              />
            ) : (
              <span className="min-w-0 truncate">
                {selectedItem ? selectedItem.label : placeholder}
              </span>
            )}
            {searchable && value !== null && (
              <Clear onClick={(event) => {
                event.stopPropagation();
                setSearchValue("");
                handleValueChange(null);
              }}>
                <button type="button" className="flex h-5 w-5 items-center justify-center">
                  <svg
                    className="w-3 h-3 text-muted-foreground"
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
                className="w-4 h-4 text-muted-foreground"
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
            <Positioner className="z-[100]">
              <Popup
                className="relative min-w-[150px] rounded-xl border border-border bg-popover p-1 shadow-2xl shadow-black/45 outline-none"
              >
                {searchable && (
                  <div className="px-2 py-1">
                    <input
                      ref={inputRef}
                      className="w-full bg-transparent border-0 p-1.5 outline-none focus:ring-0 text-sm text-muted-foreground placeholder:text-muted-foreground/50"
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
                  className="max-h-60 overflow-y-auto [&::-webkit-scrollbar]:hidden [scrollbar-width:none]"
                >
                  {filteredItems.length === 0 && (
                    <Empty className="cursor-default select-none px-2 py-1.5 rounded-lg text-sm text-muted-foreground">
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
                          ? "bg-accent/10 text-accent-foreground"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground",
                      )}
                      onClick={() => {
                        handleValueChange(item.value);
                      }}
                    >
                      <span className="min-w-0 truncate">{item.label}</span>
                      {item.value === value && (
                        <svg
                          className="w-4 h-4 shrink-0 text-accent-foreground ml-auto"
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
