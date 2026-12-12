"use client";

import * as React from "react";
import { EntityPicker, type PickerOption } from "./entity-picker";
import { sellerKycService } from "@/features/admin/sellers/api.service";
import { brandsAdminService } from "@/features/admin/brands/api.service";
import {
  flattenCategoryTree,
  taxonomyAdminService,
} from "@/features/admin/taxonomy/api.service";
import type { CategoryLevel } from "@/types/admin";

export type { PickerOption };

interface PickerProps {
  value: PickerOption | null;
  onChange: (next: PickerOption | null) => void;
  id?: string;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  clearable?: boolean;
}

/** Search sellers by name, email, phone or PAN (needs seller.kyc.read). */
export function SellerPicker(props: PickerProps) {
  const search = React.useCallback(async (q: string) => {
    const res = await sellerKycService.listSellers({ q: q || undefined, limit: 10 });
    return res.items.map((s) => ({
      id: s.id,
      label: s.displayName,
      sublabel: `${s.legalName}${s.phone ? ` · ${s.phone}` : ""}`,
    }));
  }, []);

  return (
    <EntityPicker
      {...props}
      search={search}
      placeholder={props.placeholder ?? "Select seller"}
      searchPlaceholder="Search sellers…"
      emptyText="No sellers match."
    />
  );
}

/** Search brands by name (needs catalog.taxonomy.manage). */
export function BrandPicker(props: PickerProps) {
  const search = React.useCallback(async (q: string) => {
    const res = await brandsAdminService.list({ q: q || undefined, limit: 10 });
    return res.items.map((b) => ({
      id: b.id,
      label: b.name,
      sublabel: `${b.type === "PRIVATE_LABEL" ? "Private label" : "Marketplace"}${b.status === "INACTIVE" ? " · Inactive" : ""}`,
    }));
  }, []);

  return (
    <EntityPicker
      {...props}
      search={search}
      placeholder={props.placeholder ?? "Select brand"}
      searchPlaceholder="Search brands…"
      emptyText="No brands match."
    />
  );
}

/**
 * Pick a category from the taxonomy tree (needs catalog.taxonomy.manage). The tree is loaded
 * once per picker and filtered locally by name or path.
 */
export function CategoryPicker({
  levels,
  excludeId,
  ...props
}: PickerProps & {
  /** Only offer these levels, e.g. MASTER and SUB for a new category's parent. */
  levels?: CategoryLevel[];
  /** Hide this category (and nothing else). */
  excludeId?: string;
}) {
  const treeRef = React.useRef<ReturnType<typeof taxonomyAdminService.getCategoryTree> | null>(
    null
  );
  const levelsKey = levels?.join(",") ?? "";

  const search = React.useCallback(
    async (q: string) => {
      if (!treeRef.current) treeRef.current = taxonomyAdminService.getCategoryTree();
      let res;
      try {
        res = await treeRef.current;
      } catch (err) {
        treeRef.current = null;
        throw err;
      }
      const allowed = levelsKey ? levelsKey.split(",") : null;
      const term = q.toLowerCase();
      return flattenCategoryTree(res.data.categories ?? [])
        .filter((c) => (!allowed || allowed.includes(c.level)) && c.id !== excludeId)
        .filter(
          (c) =>
            !term ||
            c.name.toLowerCase().includes(term) ||
            c.path.toLowerCase().includes(term)
        )
        .slice(0, 50)
        .map((c) => ({
          id: c.id,
          label: c.name,
          sublabel: `${c.path} · ${c.levelLabel}${c.isActive ? "" : " · Inactive"}`,
        }));
    },
    [levelsKey, excludeId]
  );

  return (
    <EntityPicker
      {...props}
      search={search}
      placeholder={props.placeholder ?? "Select category"}
      searchPlaceholder="Search categories…"
      emptyText="No categories match."
    />
  );
}
