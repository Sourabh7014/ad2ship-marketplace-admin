"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { parseAdminApiError, type AdminApiError } from "@/lib/admin-api";
import type { PaginatedResult, PaginationLink, PaginationMeta } from "@/types/admin";

interface Settled<T> {
  key: string;
  tick: number;
  data: T | null;
  error: AdminApiError | null;
}

/**
 * Loads data for `key`; pass null to load nothing. A new key drops the old data, while
 * reload() keeps it on screen until the fresh copy arrives. State is only set when a request
 * settles, never synchronously inside the effect.
 */
export function useAdminQuery<T>(key: string | null, fetcher: () => Promise<T>) {
  const [tick, setTick] = React.useState(0);
  const [settled, setSettled] = React.useState<Settled<T> | null>(null);
  const fetcherRef = React.useRef(fetcher);

  React.useEffect(() => {
    fetcherRef.current = fetcher;
  });

  React.useEffect(() => {
    if (key === null) return;
    let active = true;

    fetcherRef
      .current()
      .then((data) => {
        if (active) setSettled({ key, tick, data, error: null });
      })
      .catch((err) => {
        if (!active) return;
        setSettled((prev) => ({
          key,
          tick,
          data: prev?.key === key ? prev.data : null,
          error: parseAdminApiError(err),
        }));
      });

    return () => {
      active = false;
    };
  }, [key, tick]);

  const sameKey = key !== null && settled?.key === key;
  const current = sameKey && settled?.tick === tick;

  const reload = React.useCallback(() => setTick((t) => t + 1), []);

  /** Replace the loaded data in place, e.g. with the record an action returned. */
  const setData = React.useCallback((updater: (prev: T) => T) => {
    setSettled((prev) =>
      prev && prev.data !== null ? { ...prev, data: updater(prev.data) } : prev
    );
  }, []);

  return {
    data: sameKey ? (settled?.data ?? null) : null,
    error: current ? (settled?.error ?? null) : null,
    loading: key !== null && !current,
    reload,
    setData,
  };
}

const EMPTY_META: PaginationMeta = {
  total_pages: 1,
  total_items: 0,
  current_page: 1,
  per_page: 20,
};
const EMPTY_LINK: PaginationLink = { next: false, prev: false };

/** useAdminQuery for list endpoints: items, meta and link with safe defaults. */
export function useAdminList<T>(
  key: string | null,
  fetcher: () => Promise<PaginatedResult<T>>
) {
  const query = useAdminQuery(key, fetcher);
  return {
    ...query,
    items: query.data?.items ?? [],
    meta: query.data?.meta ?? EMPTY_META,
    link: query.data?.link ?? EMPTY_LINK,
  };
}

/** Mirrors list filters into the URL (replace, no scroll) so views can be linked and reloaded. */
export function useUrlQuerySync(
  path: string,
  params: Record<string, string | number | null | undefined>
) {
  const router = useRouter();
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === "") continue;
    search.set(k, String(v));
  }
  const qs = search.toString();

  React.useEffect(() => {
    router.replace(qs ? `${path}?${qs}` : path, { scroll: false });
  }, [path, qs, router]);
}

/** Page and page size read from the URL once, with page reset helpers. */
export function usePageState(
  searchParams: Pick<URLSearchParams, "get"> | null,
  defaultLimit = 20
) {
  const [page, setPage] = React.useState<number>(
    Math.max(1, Number(searchParams?.get("page") || 1) || 1)
  );
  const [limit, setLimitState] = React.useState<number>(
    Math.min(100, Math.max(1, Number(searchParams?.get("limit") || defaultLimit) || defaultLimit))
  );
  const setLimit = React.useCallback((next: number) => {
    setLimitState(next);
    setPage(1);
  }, []);
  return { page, setPage, limit, setLimit };
}
