"use client";

import { Combobox } from "@base-ui/react/combobox";
import {
  forwardRef,
  useCallback,
  useMemo,
  useRef,
  useState,
} from "react";
import { cn } from "@/lib/utils";

interface ComboboxWithSelectButtonProps {
  value: string | null;
  onValueChange: (value: string | null) => void;
  options: Array<{ value: string | null; label: string }>;
  disabled?: boolean;
  required?: boolean;
  searchable?: boolean;
  className?: string;
  triggerClassName?: string;
  label?: string;
  name?: string;
}

const DEFAULT_OPTIONS: Array<{ value: string | null; label: string }> = [];

export const CossPCombobox18 = forwardRef<
  HTMLSpanElement,
  ComboboxWithSelectButtonProps
>(
  (
    {
      value,
      onValueChange,
      options = DEFAULT_OPTIONS,
      disabled = false,
      required = false,
      searchable = false,
      className,
      triggerClassName,
      label,
      name,
    },
    ref,
  ) => {
    const [searchValue, setSearchValue] = useState("");
    const inputRef = useRef<HTMLInputElement>(null);

    const filteredOptions = useMemo(
      () =>
        options.filter((option) =>
          option.label.toLowerCase().includes(searchValue.toLowerCase()),
        ),
      [options, searchValue],
    );

    const handleValueChange = useCallback(
      (next: string | null) => {
        setSearchValue(next ?? "");
        onValueChange(next);
      },
      [onValueChange],
    );

    const selectedOption = useMemo(
      () => options.find((option) => option.value === value),
      [value, options],
    );

    const displayLabel = selectedOption
      ? selectedOption.label
      : value === ""
      ? ""
      : "Select";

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
    } = Combobox;

    return (
      <span ref={ref} className={cn("inline-block w-full", className)}>
        {label && (
          <span className={cn("block text-xs font-semibold text-muted-foreground mb-1.5")}>
            {label}
          </span>
        )}
        <Root
          value={value ?? ""}
          onValueChange={handleValueChange}
          disabled={disabled}
          required={required}
          name={name}
        >
          <Trigger
            disabled={disabled}
            className={cn(
              "inline-flex w-full items-center justify-between gap-2 rounded-xl border border-border bg-muted px-3 py-2 text-sm leading-normal text-muted-foreground transition-colors focus:outline-none focus:ring-1 focus:ring-accent focus:border-accent/40 disabled:opacity-60",
              triggerClassName,
            )}
          >
            <span className="min-w-0 truncate">
              {searchable ? (
                <Input
                  className="w-full min-w-0 bg-transparent border-0 p-0 outline-none focus:ring-0 text-sm leading-normal"
                  value={searchValue}
                  onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
                    setSearchValue(event.target.value)
                  }
                  disabled={disabled}
                  ref={inputRef}
                />
              ) : (
                displayLabel || "Select"
              )}
            </span>
            {searchable && value !== null && (
              <Clear
                onClick={(event: React.MouseEvent) => {
                  event.stopPropagation();
                  setSearchValue("");
                  handleValueChange(null);
                }}
              >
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
                    placeholder="Search…"
                    value={searchValue}
                    onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
                      setSearchValue(event.target.value)
                    }
                    onFocus={(event) => {
                      event.currentTarget.select();
                    }}
                    autoFocus
                  />
                </div>
              )}
              <List className="max-h-60 overflow-y-auto">
                {value === null && searchable ? (
                  <Item
                    className="cursor-pointer select-none px-2 py-1.5 rounded-lg text-sm text-muted-foreground hover:bg-zinc-900/50"
                    onClick={() => {
                      handleValueChange(null);
                    }}
                  >
                    Clear
                  </Item>
                ) : null}
                {filteredOptions.map((option) => (
                  <Item
                    key={String(option.value)}
                    value={option.value ?? ""}
                    className={cn(
                      "cursor-pointer select-none flex items-center gap-2 px-2 py-1.5 rounded-lg text-sm",
                      option.value === value
                        ? "bg-accent/10 text-accent-foreground"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                    onClick={() => {
                      handleValueChange(option.value);
                    }}
                  >
                    <span className="min-w-0 truncate">{option.label}</span>
                    {option.value === value && (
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

CossPCombobox18.displayName = "CossPCombobox18";
