"use client";

import * as React from "react";
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

export interface AppPaginationProps extends React.ComponentProps<"div"> {
  currentPage: number;
  totalPages: number;
  totalCount?: number;
  pageSize?: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
  pageSizeOptions?: number[];
  itemLabel?: string;
  className?: string;
}

export function AppPagination({
  currentPage,
  totalPages,
  totalCount,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 20, 50, 100],
  itemLabel = "results",
  className,
  ...props
}: AppPaginationProps) {
  const pageCount = Math.max(1, totalPages);
  const current = Math.min(Math.max(1, currentPage), pageCount);

  // Calculate visible range numbers
  const maxVisible = 5;
  let startPage = Math.max(1, current - Math.floor(maxVisible / 2));
  let endPage = startPage + maxVisible - 1;

  if (endPage > pageCount) {
    endPage = pageCount;
    startPage = Math.max(1, endPage - maxVisible + 1);
  }

  const visiblePages = Array.from(
    { length: endPage - startPage + 1 },
    (_, i) => startPage + i
  );

  // Result bounds calculation if totalCount and pageSize are provided
  const hasRangeInfo = typeof totalCount === "number" && typeof pageSize === "number";
  const startIdx = hasRangeInfo
    ? totalCount === 0
      ? 0
      : (current - 1) * (pageSize as number) + 1
    : null;
  const endIdx = hasRangeInfo
    ? Math.min(current * (pageSize as number), totalCount as number)
    : null;

  return (
    <div
      className={cn(
        "flex flex-col sm:flex-row sm:flex-wrap items-center justify-between gap-3 px-4 py-3",
        "rounded-xl border border-border",
        "bg-card shadow-xs",
        className
      )}
      {...props}
    >
      {/* Left side: Results count & page size selector */}
      <div className="flex flex-wrap items-center justify-between sm:justify-start gap-3 text-xs text-muted-foreground font-medium w-full sm:w-auto min-w-0 tabular-nums">
        {hasRangeInfo && (
          <span className="whitespace-nowrap">
            Showing{" "}
            <span className="font-semibold text-foreground">
              {startIdx}-{endIdx}
            </span>{" "}
            of{" "}
            <span className="font-semibold text-foreground">
              {totalCount}
            </span>{" "}
            {itemLabel}
          </span>
        )}

        {onPageSizeChange && typeof pageSize === "number" && (
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-muted-foreground whitespace-nowrap">
              Show
            </span>
            <Select
              value={`${pageSize}`}
              onValueChange={(val: string) => onPageSizeChange(Number(val))}
            >
              <SelectTrigger
                aria-label="Items per page"
                className="h-8 w-[76px] rounded-lg border border-border bg-background text-xs font-semibold text-foreground px-2.5 shadow-2xs focus:ring-ring/30"
              >
                <SelectValue placeholder={`${pageSize}`} />
              </SelectTrigger>
              <SelectContent
                side="top"
                className="rounded-xl border-border shadow-xl bg-popover"
              >
                {pageSizeOptions.map((option) => (
                  <SelectItem
                    key={option}
                    value={`${option}`}
                    className="text-xs font-semibold cursor-pointer rounded-lg"
                  >
                    {option}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span className="text-muted-foreground whitespace-nowrap">
              per page
            </span>
          </div>
        )}
      </div>

      {/* Right side: Page navigation controls */}
      <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 w-full sm:w-auto min-w-0 max-w-full tabular-nums">
        <span className="text-xs font-medium text-muted-foreground whitespace-nowrap">
          Page{" "}
          <span className="font-semibold text-foreground">
            {current}
          </span>{" "}
          of{" "}
          <span className="font-semibold text-foreground">
            {pageCount}
          </span>
        </span>

        <div className="flex items-center gap-1 max-w-full overflow-x-auto">
          {/* First Page */}
          <button
            type="button"
            aria-label="Go to first page"
            onClick={() => onPageChange(1)}
            disabled={current <= 1}
            className={btnClass}
          >
            <ChevronsLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          {/* Previous Page */}
          <button
            type="button"
            aria-label="Go to previous page"
            onClick={() => onPageChange(current - 1)}
            disabled={current <= 1}
            className={btnClass}
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          {/* Number Pills */}
          {visiblePages.map((page) => (
            <button
              key={page}
              type="button"
              aria-label={`Page ${page}`}
              aria-current={current === page ? "page" : undefined}
              onClick={() => onPageChange(page)}
              className={cn(
                "h-8 min-w-8 px-2 flex items-center justify-center rounded-lg text-xs font-semibold transition-colors duration-150 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                current === page
                  ? "bg-primary text-primary-foreground shadow-xs border border-primary"
                  : btnClass
              )}
            >
              {page}
            </button>
          ))}

          {/* Next Page */}
          <button
            type="button"
            aria-label="Go to next page"
            onClick={() => onPageChange(current + 1)}
            disabled={current >= pageCount}
            className={btnClass}
          >
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          {/* Last Page */}
          <button
            type="button"
            aria-label="Go to last page"
            onClick={() => onPageChange(pageCount)}
            disabled={current >= pageCount}
            className={btnClass}
          >
            <ChevronsRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}

const btnClass =
  "h-8 w-8 flex items-center justify-center rounded-lg border border-input bg-card text-foreground/80 cursor-pointer " +
  "hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring " +
  "disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-card disabled:hover:text-foreground/80 " +
  "transition-colors duration-150";

export default AppPagination;
