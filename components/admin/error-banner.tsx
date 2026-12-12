"use client";

import * as React from "react";
import { AlertCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AdminApiError } from "@/lib/admin-api";
import { cn } from "@/lib/utils";

interface ErrorBannerProps {
  error: AdminApiError | null;
  title?: string;
  onRetry?: () => void;
  className?: string;
}

export function ErrorBanner({
  error,
  title,
  onRetry,
  className,
}: ErrorBannerProps) {
  if (!error) return null;

  const blockers = error.details?.blockers;

  return (
    <div
      role="alert"
      className={cn(
        "rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/90 dark:bg-rose-950/30 p-4 text-rose-900 dark:text-rose-200",
        className
      )}
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1.5 min-w-0">
            <p className="text-sm font-semibold">
              {title || error.message}
            </p>
            {title && error.message && (
              <p className="text-xs text-rose-700 dark:text-rose-300">
                {error.message}
              </p>
            )}
            {Array.isArray(blockers) && blockers.length > 0 && (
              <ul className="list-disc list-inside text-xs space-y-0.5 text-rose-700 dark:text-rose-300 pt-1">
                {blockers.map((b, i) => (
                  <li key={i}>{b}</li>
                ))}
              </ul>
            )}
            {error.errors.length > 0 && (
              <ul className="list-disc list-inside text-xs space-y-0.5 text-rose-700 dark:text-rose-300 pt-1">
                {error.errors.map((fe, i) => (
                  <li key={`${fe.field}-${i}`}>
                    <span className="font-semibold">{fe.field}:</span> {fe.message}
                  </li>
                ))}
              </ul>
            )}
            {error.requestId && (
              <p className="text-[11px] font-mono bg-rose-100/90 dark:bg-rose-900/40 inline-block px-2 py-0.5 rounded mt-1">
                Request ID: {error.requestId}
              </p>
            )}
          </div>
        </div>
        {onRetry && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onRetry}
            className="self-start shrink-0 h-8 text-xs border-rose-300 dark:border-rose-800 hover:bg-rose-100 dark:hover:bg-rose-900/40 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
            Retry
          </Button>
        )}
      </div>
    </div>
  );
}
