"use client";

import * as React from "react";
import { Check, ChevronsUpDown, Loader2, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import useDebounce from "@/hooks/use-debounce";
import { cn } from "@/lib/utils";

export interface PickerOption {
  id: string;
  label: string;
  sublabel?: string;
}

interface EntityPickerProps {
  value: PickerOption | null;
  onChange: (next: PickerOption | null) => void;
  /** Called with the trimmed query ("" when the list first opens). */
  search: (q: string) => Promise<PickerOption[]>;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  clearable?: boolean;
  id?: string;
  className?: string;
}

/** Combobox that searches the API as you type. */
export function EntityPicker({
  value,
  onChange,
  search,
  placeholder = "Select…",
  searchPlaceholder = "Search…",
  emptyText = "No matches.",
  disabled,
  clearable = true,
  id,
  className,
}: EntityPickerProps) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const debounced = useDebounce(query.trim(), 250);
  const [settled, setSettled] = React.useState<{
    key: string;
    items: PickerOption[];
    failed: boolean;
  } | null>(null);

  const searchRef = React.useRef(search);
  React.useEffect(() => {
    searchRef.current = search;
  });

  const requestKey = open ? `q:${debounced}` : null;

  React.useEffect(() => {
    if (requestKey === null) return;
    let active = true;
    searchRef
      .current(debounced)
      .then((items) => {
        if (active) setSettled({ key: requestKey, items, failed: false });
      })
      .catch(() => {
        if (active) setSettled({ key: requestKey, items: [], failed: true });
      });
    return () => {
      active = false;
    };
  }, [requestKey, debounced]);

  const loading = requestKey !== null && settled?.key !== requestKey;
  const items = settled?.key === requestKey ? settled.items : [];
  const failed = settled?.key === requestKey && settled.failed;

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <div className={cn("relative", className)}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            disabled={disabled}
            className={cn(
              "w-full justify-between font-normal h-9 rounded-lg px-3 border-input bg-card text-[13px]",
              clearable && value && "pr-14",
              !value && "text-muted-foreground"
            )}
          >
            <span className="truncate text-left">
              {value ? value.label : placeholder}
            </span>
            <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 opacity-50" aria-hidden="true" />
          </Button>
        </PopoverTrigger>
        {clearable && value && !disabled && (
          <button
            type="button"
            aria-label="Clear selection"
            onClick={() => onChange(null)}
            className="absolute right-8 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
      <PopoverContent
        align="start"
        className="w-[var(--radix-popover-trigger-width)] min-w-[260px] p-0"
      >
        <div className="relative border-b border-border">
          <Search
            className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
            aria-hidden="true"
          />
          <Input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value.slice(0, 100))}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="h-9 border-0 pl-8 rounded-none shadow-none focus-visible:ring-0"
          />
        </div>
        <div role="listbox" className="max-h-64 overflow-y-auto p-1">
          {loading ? (
            <div className="flex items-center gap-2 px-3 py-3 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              Searching…
            </div>
          ) : failed ? (
            <p className="px-3 py-3 text-xs text-[var(--admin-danger-fg,#B91C1C)]">
              Could not load options.
            </p>
          ) : items.length === 0 ? (
            <p className="px-3 py-3 text-xs text-muted-foreground">{emptyText}</p>
          ) : (
            items.map((item) => {
              const selected = value?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    onChange(item);
                    setOpen(false);
                    setQuery("");
                  }}
                  className={cn(
                    "flex w-full items-start gap-2 rounded-md px-2.5 py-2 text-left text-sm cursor-pointer hover:bg-muted focus-visible:bg-muted focus-visible:outline-none",
                    selected && "bg-[var(--sidebar-accent)] text-[var(--sidebar-accent-foreground)]"
                  )}
                >
                  <Check
                    className={cn("h-3.5 w-3.5 mt-0.5 shrink-0", selected ? "opacity-100" : "opacity-0")}
                    aria-hidden="true"
                  />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{item.label}</span>
                    {item.sublabel && (
                      <span className="block truncate text-[11px] text-muted-foreground">
                        {item.sublabel}
                      </span>
                    )}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
