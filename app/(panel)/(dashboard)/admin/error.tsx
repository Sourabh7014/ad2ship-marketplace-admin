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
    <div className="min-h-[70vh] flex items-center justify-center px-6" data-admin-surface="true">
      <div className="text-center max-w-md rounded-xl border border-border bg-card p-6 shadow-[var(--admin-card-shadow)]">
        <h1 className="text-lg font-semibold text-foreground mb-2">
          Something went wrong on this page
        </h1>
        <p className="text-sm text-muted-foreground leading-relaxed mb-6">
          This specific page failed to load — the rest of the management panel is operating normally.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={reset}
            className="h-9 px-4 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors cursor-pointer"
          >
            Try Again
          </button>
          {/*
            Intentional <a> tag, not <Link>: client router state may be corrupted in error boundary. Full reload clears it.
          */}
          <a
            href="/admin/dashboard"
            className="h-9 px-4 rounded-lg border border-input bg-card text-foreground text-sm font-medium flex items-center hover:bg-muted transition-colors"
          >
            Go to Dashboard
          </a>
        </div>

        {error?.message && (
          <div className="mt-4 p-3 rounded-xl bg-[var(--admin-danger-bg)] text-[var(--admin-danger-fg)] text-xs font-mono text-left overflow-auto max-h-40 border border-[var(--admin-danger-border)]">
            <strong>Error:</strong> {error.message}
          </div>
        )}

        {error.digest && (
          <p className="mt-4 text-xs text-muted-foreground font-mono">
            Reference: {error.digest}
          </p>
        )}
      </div>
    </div>
  );
}
