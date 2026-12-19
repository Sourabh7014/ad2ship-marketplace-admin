"use client";

import * as React from "react";
import { AppPagination } from "@/components/ui/app-pagination";
import type { PaginationLink, PaginationMeta } from "@/types/admin";

interface AdminPaginationBarProps {
  meta: PaginationMeta;
  link?: PaginationLink;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  itemLabel?: string;
}

export function AdminPaginationBar({
  meta,
  onPageChange,
  onPageSizeChange,
  itemLabel = "items",
}: AdminPaginationBarProps) {
  if (!meta) return null;

  return (
    <AppPagination
      currentPage={meta.current_page}
      totalPages={Math.max(1, meta.total_pages)}
      totalCount={meta.total_items}
      pageSize={meta.per_page}
      pageSizeOptions={[10, 20, 50, 100]}
      onPageChange={onPageChange}
      onPageSizeChange={onPageSizeChange}
      itemLabel={itemLabel}
    />
  );
}
