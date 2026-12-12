'use client';

/**
 * Admin panel ka error boundary — seller/storefront se alag.
 */
import { useEffect } from 'react';

export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[admin] render failed:', error);
  }, [error]);

  return (
    <div className="min-h-[70vh] flex items-center justify-center px-6">
      <div className="text-center max-w-md">
        <h1 className="text-lg font-bold text-foreground mb-2">
          Something went wrong on this page
        </h1>
        <p className="text-sm text-muted-foreground leading-relaxed mb-6">
          This specific page failed to load — the rest of the management panel is operating normally.
        </p>

        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={reset}
            className="h-10 px-5 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-colors cursor-pointer"
          >
            Try Again
          </button>
          {/*
            Intentional <a> tag, not <Link>: client router state may be corrupted in error boundary. Full reload clears it.
          */}
          <a
            href="/admin/dashboard"
            className="h-10 px-5 rounded-lg border border-border text-foreground text-sm font-semibold flex items-center hover:bg-muted transition-colors"
          >
            Go to Dashboard
          </a>
        </div>

        {error?.message && (
          <div className="mt-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 text-xs font-mono text-left overflow-auto max-h-40 border border-rose-200 dark:border-rose-900/50">
            <strong>Error:</strong> {error.message}
          </div>
        )}

        {error.digest && (
          <p className="mt-4 text-[11px] text-muted-foreground font-mono">
            Reference: {error.digest}
          </p>
        )}
      </div>
    </div>
  );
}
