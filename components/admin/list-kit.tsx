"use client";

import * as React from "react";
import { RefreshCw, Search, X, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { cn } from "@/lib/utils";

const ALL = "__all__";

export interface FilterOption {
  value: string;
  label: string;
}

interface FilterSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: FilterOption[];
  /** Label of the "no filter" choice; its value is "". */
  allLabel?: string;
  ariaLabel: string;
  className?: string;
}

/** A filter dropdown whose empty value means "all". */
export function FilterSelect({
  value,
  onChange,
  options,
  allLabel = "All",
  ariaLabel,
  className,
}: FilterSelectProps) {
  return (
    <Select
      value={value || ALL}
      onValueChange={(v) => onChange(v === ALL ? "" : v)}
    >
      <SelectTrigger
        aria-label={ariaLabel}
        className={cn("h-9 w-full sm:w-[180px] rounded-lg text-[13px] border-input", className)}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{allLabel}</SelectItem>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  ariaLabel?: string;
  className?: string;
  maxLength?: number;
}

export function SearchInput({
  value,
  onChange,
  placeholder,
  ariaLabel,
  className,
  maxLength = 100,
}: SearchInputProps) {
  return (
    <div className={cn("relative flex-1 min-w-[200px] max-w-md", className)}>
      <Search
        className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
        aria-hidden="true"
      />
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value.slice(0, maxLength))}
        maxLength={maxLength}
        aria-label={ariaLabel || placeholder}
        placeholder={placeholder}
        className="pl-9 pr-9 rounded-lg h-9 text-sm"
      />
      {value && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => onChange("")}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer rounded p-0.5"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export function RefreshButton({
  loading,
  onClick,
  label = "Refresh",
}: {
  loading: boolean;
  onClick: () => void;
  label?: string;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={onClick}
      disabled={loading}
      className="h-9 gap-2 rounded-lg px-3 text-[13px] font-medium"
    >
      <RefreshCw
        className={cn("h-3.5 w-3.5", loading && "animate-spin motion-reduce:animate-none")}
        aria-hidden="true"
      />
      {label}
    </Button>
  );
}

export function ListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="divide-y divide-border" aria-busy="true" aria-live="polite">
      <div className="px-4 py-2.5 bg-[var(--admin-surface-subtle,var(--muted))]">
        <Skeleton className="h-4 w-2/3 rounded-md" />
      </div>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="px-4 py-3 flex items-center gap-4">
          <Skeleton className="h-4 w-28 rounded-md shrink-0" />
          <Skeleton className="h-4 flex-1 rounded-md" />
          <Skeleton className="h-5 w-20 rounded-full shrink-0" />
        </div>
      ))}
    </div>
  );
}

export function ListEmpty({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <Empty className="py-14">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        {description && <EmptyDescription>{description}</EmptyDescription>}
      </EmptyHeader>
      {action}
    </Empty>
  );
}

/** "Total matching: N" counter shown at the end of a filter bar. */
export function TotalCount({ total, label = "Total" }: { total: number; label?: string }) {
  return (
    <div className="text-[13px] text-muted-foreground font-medium whitespace-nowrap">
      {label}:{" "}
      <span className="font-semibold text-foreground tabular-nums">{total}</span>
    </div>
  );
}
