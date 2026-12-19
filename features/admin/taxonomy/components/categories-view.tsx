"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  ChevronDown,
  ChevronRight,
  FolderTree,
  Pencil,
  Plus,
  Ruler,
  Tags,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AdminPageHeader } from "@/components/admin/page-header";
import { PermissionRequiredCard } from "@/components/admin/permission-card";
import { StatusBadge } from "@/components/admin/status-badge";
import { ErrorBanner } from "@/components/admin/error-banner";
import { ListEmpty, RefreshButton, SearchInput } from "@/components/admin/list-kit";
import { DetailGrid, SectionCard } from "@/components/admin/detail-kit";
import { useAdminQuery, useUrlQuerySync } from "@/hooks/use-admin-query";
import { useUser } from "@/context/UserContext";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import { isValidUuid } from "@/lib/admin-format";
import { taxonomyAdminService } from "@/features/admin/taxonomy/api.service";
import {
  AttributeFormDialog,
  CategoryFormDialog,
  DeleteDialog,
  SizeGroupMappingDialog,
} from "./taxonomy-dialogs";
import type {
  Category,
  CategoryAttribute,
  CategoryDetail,
  CategoryNode,
  CategorySizeGroup,
} from "@/types/admin";
import { cn } from "@/lib/utils";

type Dialog =
  | { kind: "create"; parent: { id: string; name: string; levelNumber: number } | null }
  | { kind: "edit"; category: Category }
  | { kind: "delete"; category: Category }
  | { kind: "attribute"; attribute: CategoryAttribute | null }
  | { kind: "delete-attribute"; attribute: CategoryAttribute }
  | { kind: "mapping"; mapping: CategorySizeGroup | null }
  | { kind: "delete-mapping"; mapping: CategorySizeGroup };

/** Keep nodes that match, or that have a matching descendant. */
function filterTree(nodes: CategoryNode[], term: string): CategoryNode[] {
  if (!term) return nodes;
  const out: CategoryNode[] = [];
  for (const n of nodes) {
    const children = filterTree(n.children ?? [], term);
    if (n.name.toLowerCase().includes(term) || children.length > 0) {
      out.push({ ...n, children });
    }
  }
  return out;
}

export function CategoriesView() {
  const searchParams = useSearchParams();
  const { user } = useUser();
  const canManage = hasAdminPermission(user, ADMIN_PERMISSIONS.TAXONOMY_MANAGE);

  const [selectedId, setSelectedId] = React.useState(() => {
    const v = searchParams?.get("id") || "";
    return isValidUuid(v) ? v : "";
  });
  const [search, setSearch] = React.useState("");
  const [collapsed, setCollapsed] = React.useState<Set<string>>(new Set());
  const [dialog, setDialog] = React.useState<Dialog | null>(null);

  useUrlQuerySync("/admin/catalog/categories", { id: selectedId });

  const tree = useAdminQuery(canManage ? "tree" : null, () =>
    taxonomyAdminService.getCategoryTree().then((r) => r.data.categories ?? [])
  );
  const detail = useAdminQuery(canManage && selectedId ? `category:${selectedId}` : null, () =>
    taxonomyAdminService.getCategory(selectedId).then((r) => r.data)
  );

  const afterChange = (next?: CategoryDetail) => {
    tree.reload();
    if (next) {
      if (next.id === selectedId) detail.setData(() => next);
      else setSelectedId(next.id);
    } else {
      detail.reload();
    }
  };

  if (user && !canManage) {
    return (
      <PermissionRequiredCard
        permission="catalog.taxonomy.manage"
        description="to manage categories."
      />
    );
  }

  const term = search.trim().toLowerCase();
  const nodes = filterTree(tree.data ?? [], term);
  const toggle = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const renderNode = (node: CategoryNode, depth: number): React.ReactNode => {
    const hasChildren = (node.children?.length ?? 0) > 0;
    const open = term ? true : !collapsed.has(node.id);
    const selected = node.id === selectedId;
    return (
      <li key={node.id}>
        <div
          className={cn(
            "flex items-center gap-1 rounded-md pr-2 text-sm",
            selected ? "bg-primary/10 text-primary font-semibold" : "hover:bg-muted"
          )}
          style={{ paddingLeft: depth * 16 + 4 }}
        >
          {hasChildren ? (
            <button
              type="button"
              aria-label={open ? `Collapse ${node.name}` : `Expand ${node.name}`}
              aria-expanded={open}
              onClick={() => toggle(node.id)}
              className="p-1 rounded text-muted-foreground hover:text-foreground cursor-pointer"
            >
              {open ? (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          ) : (
            <span className="w-[22px]" aria-hidden="true" />
          )}
          <button
            type="button"
            onClick={() => setSelectedId(node.id)}
            aria-current={selected ? "true" : undefined}
            className="flex-1 min-w-0 flex items-center gap-2 py-1.5 text-left cursor-pointer"
          >
            <span className={cn("truncate", !node.isActive && "text-muted-foreground line-through")}>
              {node.name}
            </span>
            <span className="ml-auto text-[11px] text-muted-foreground tabular-nums shrink-0">
              {node.productCount}
            </span>
          </button>
        </div>
        {hasChildren && open && (
          <ul>{node.children.map((c) => renderNode(c, depth + 1))}</ul>
        )}
      </li>
    );
  };

  const cat = detail.data;

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1600px] mx-auto">
      <AdminPageHeader
        eyebrow="Catalog"
        title="Categories"
        description="Three levels: main category → sub-category → article type. Products attach to article types; attributes and size groups pass down to subcategories."
        actions={
          <>
            <RefreshButton
              loading={tree.loading}
              onClick={() => {
                tree.reload();
                if (selectedId) detail.reload();
              }}
            />
            <Button
              type="button"
              size="sm"
              onClick={() => setDialog({ kind: "create", parent: null })}
              className="gap-1.5 rounded-lg"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              New main category
            </Button>
          </>
        }
      />

      {tree.error && <ErrorBanner error={tree.error} onRetry={tree.reload} />}

      <div className="grid gap-5 lg:grid-cols-[340px_1fr] items-start">
        <Card className="border-border/80 py-3 shadow-xs gap-3 lg:sticky lg:top-20">
          <div className="px-3">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Filter categories…"
              className="max-w-none"
            />
          </div>
          <div className="px-2 max-h-[70vh] overflow-y-auto">
            {tree.loading && !tree.data ? (
              <div className="space-y-2 p-2">
                {Array.from({ length: 8 }).map((_, i) => (
                  <Skeleton key={i} className="h-7 w-full" />
                ))}
              </div>
            ) : nodes.length === 0 ? (
              <p className="p-3 text-xs text-muted-foreground">
                {term ? "No category matches." : "No categories yet."}
              </p>
            ) : (
              <ul aria-label="Category tree">{nodes.map((n) => renderNode(n, 0))}</ul>
            )}
          </div>
        </Card>

        <div className="space-y-4 min-w-0">
          {!selectedId ? (
            <Card className="border-border/80 shadow-xs">
              <ListEmpty
                icon={FolderTree}
                title="Pick a category"
                description="Choose a category on the left to see and edit its settings, attributes and size groups."
              />
            </Card>
          ) : detail.loading && !cat ? (
            <Skeleton className="h-80 w-full rounded-2xl" />
          ) : !cat ? (
            <ErrorBanner error={detail.error} onRetry={detail.reload} />
          ) : (
            <>
              {detail.error && <ErrorBanner error={detail.error} onRetry={detail.reload} />}
              <SectionCard
                title={
                  <span className="flex flex-wrap items-center gap-2">
                    {cat.name}
                    <StatusBadge label={cat.levelLabel} tone="info" />
                    {!cat.isActive && <StatusBadge label="Inactive" tone="neutral" />}
                  </span>
                }
                description={cat.path}
                actions={
                  <>
                    {cat.levelNumber < 3 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setDialog({
                            kind: "create",
                            parent: { id: cat.id, name: cat.name, levelNumber: cat.levelNumber },
                          })
                        }
                        className="rounded-lg gap-1"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        Add {cat.levelNumber === 1 ? "sub-category" : "article type"}
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setDialog({ kind: "edit", category: cat })}
                      className="rounded-lg gap-1"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      Edit
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setDialog({ kind: "delete", category: cat })}
                      className="rounded-lg gap-1 border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-950/30"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Delete
                    </Button>
                  </>
                }
              >
                <DetailGrid
                  columns={4}
                  items={[
                    { label: "Slug", value: cat.slug, mono: true },
                    { label: "Default HSN", value: cat.defaultHsnCode, mono: true },
                    { label: "Sort order", value: cat.sortOrder },
                    {
                      label: "Returns",
                      value: [
                        cat.isReturnable ? "Returnable" : "Not returnable",
                        cat.isExchangeable ? "exchangeable" : "no exchange",
                        cat.returnWindowDays !== null ? `${cat.returnWindowDays} days` : null,
                      ]
                        .filter(Boolean)
                        .join(", "),
                    },
                    { label: "Products", value: cat.productCount },
                    { label: "Subcategories", value: cat.childCount },
                    { label: "Sellers approved", value: cat.sellerCategoryCount },
                  ]}
                />
              </SectionCard>

              <SectionCard
                title={
                  <span className="flex items-center gap-2">
                    <Tags className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                    Attributes ({cat.attributes.length})
                  </span>
                }
                description="Product details sellers fill in for this category and below."
                actions={
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setDialog({ kind: "attribute", attribute: null })}
                    className="rounded-lg gap-1"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add attribute
                  </Button>
                }
                contentClassName="px-0"
              >
                <AttributesTable
                  attributes={cat.attributes}
                  onEdit={(a) => setDialog({ kind: "attribute", attribute: a })}
                  onDelete={(a) => setDialog({ kind: "delete-attribute", attribute: a })}
                />
                {cat.inheritedAttributes.length > 0 && (
                  <div className="px-5 pt-4 space-y-2">
                    <p className="text-xs font-semibold text-muted-foreground">
                      Inherited from parent categories ({cat.inheritedAttributes.length})
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {cat.inheritedAttributes.map((a) => (
                        <span
                          key={a.id}
                          className="rounded-full border border-border bg-muted/50 px-2.5 py-0.5 text-xs"
                          title={`${a.inputTypeLabel}${a.allowedValues.length ? `: ${a.allowedValues.join(", ")}` : ""}`}
                        >
                          {a.label}
                          {a.isMandatory ? " *" : ""}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </SectionCard>

              <SectionCard
                title={
                  <span className="flex items-center gap-2">
                    <Ruler className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                    Size groups ({cat.sizeGroups.length})
                  </span>
                }
                description="The sizes sellers can list in this category."
                actions={
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setDialog({ kind: "mapping", mapping: null })}
                    className="rounded-lg gap-1"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add size group
                  </Button>
                }
              >
                {cat.sizeGroups.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No size group added here.</p>
                ) : (
                  <ul className="space-y-2">
                    {cat.sizeGroups.map((m) => (
                      <li
                        key={m.id}
                        className="flex flex-wrap items-center gap-2 rounded-lg border border-border/80 px-3 py-2"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold">
                            {m.sizeGroup.name}{" "}
                            <span className="font-mono text-xs text-muted-foreground">
                              {m.sizeGroup.code}
                            </span>
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {m.genderLabel || "All genders"} ·{" "}
                            {m.sizeGroup.sizes.map((s) => s.name).join(", ") || "no sizes"}
                            {m.sizeChartConfig ? " · own size chart" : ""}
                          </div>
                        </div>
                        {m.isDefault && <StatusBadge label="Default" tone="success" />}
                        <div className="ml-auto flex gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => setDialog({ kind: "mapping", mapping: m })}
                            aria-label={`Edit ${m.sizeGroup.name}`}
                            className="h-8 w-8 p-0"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => setDialog({ kind: "delete-mapping", mapping: m })}
                            aria-label={`Remove ${m.sizeGroup.name}`}
                            className="h-8 w-8 p-0 text-[var(--admin-danger-fg)] hover:bg-[var(--admin-danger-bg)] hover:text-[var(--admin-danger-fg)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </SectionCard>

              {cat.children.length > 0 && (
                <SectionCard title={`Subcategories (${cat.children.length})`}>
                  <div className="flex flex-wrap gap-2">
                    {cat.children.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSelectedId(c.id)}
                        className={cn(
                          "rounded-lg border border-border px-3 py-1.5 text-xs hover:bg-muted cursor-pointer",
                          !c.isActive && "text-muted-foreground line-through"
                        )}
                      >
                        {c.name}
                        <span className="ml-1.5 text-muted-foreground tabular-nums">{c.productCount}</span>
                      </button>
                    ))}
                  </div>
                </SectionCard>
              )}
            </>
          )}
        </div>
      </div>

      {dialog?.kind === "create" && (
        <CategoryFormDialog
          parent={dialog.parent}
          onClose={() => setDialog(null)}
          onSaved={afterChange}
        />
      )}
      {dialog?.kind === "edit" && (
        <CategoryFormDialog
          category={dialog.category}
          onClose={() => setDialog(null)}
          onSaved={afterChange}
        />
      )}
      {dialog?.kind === "delete" && (
        <DeleteDialog
          title={`Delete ${dialog.category.name}?`}
          notice="A category still in use (sub-categories, products, size charts, seller approvals or commission rules) cannot be deleted. Make it inactive instead."
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            const res = await taxonomyAdminService.deleteCategory(dialog.category.id);
            toast.success(res.message || "Category deleted.");
            setSelectedId(dialog.category.parentId ?? "");
            tree.reload();
          }}
        />
      )}
      {dialog?.kind === "attribute" && cat && (
        <AttributeFormDialog
          categoryId={cat.id}
          categoryName={cat.name}
          attribute={dialog.attribute}
          onClose={() => setDialog(null)}
          onSaved={() => detail.reload()}
        />
      )}
      {dialog?.kind === "delete-attribute" && (
        <DeleteDialog
          title={`Delete attribute ${dialog.attribute.label}?`}
          notice="An attribute that products already use cannot be deleted."
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            const res = await taxonomyAdminService.deleteAttribute(dialog.attribute.id);
            toast.success(res.message || "Attribute deleted.");
            detail.reload();
          }}
        />
      )}
      {dialog?.kind === "mapping" && cat && (
        <SizeGroupMappingDialog
          categoryId={cat.id}
          categoryName={cat.name}
          mapping={dialog.mapping}
          onClose={() => setDialog(null)}
          onSaved={(next) => detail.setData(() => next)}
        />
      )}
      {dialog?.kind === "delete-mapping" && (
        <DeleteDialog
          title={`Remove ${dialog.mapping.sizeGroup.name} from this category?`}
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            const res = await taxonomyAdminService.detachSizeGroup(dialog.mapping.id);
            toast.success(res.message || "Size group removed.");
            detail.setData(() => res.data);
          }}
        />
      )}
    </div>
  );
}

function AttributesTable({
  attributes,
  onEdit,
  onDelete,
}: {
  attributes: CategoryAttribute[];
  onEdit: (a: CategoryAttribute) => void;
  onDelete: (a: CategoryAttribute) => void;
}) {
  if (attributes.length === 0) {
    return <p className="px-5 text-xs text-muted-foreground">No attributes defined on this category.</p>;
  }
  return (
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-5">Attribute</TableHead>
            <TableHead>Type</TableHead>
            <TableHead>Choices</TableHead>
            <TableHead>Rules</TableHead>
            <TableHead className="text-right pr-5">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {[...attributes]
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .map((a) => (
              <TableRow key={a.id}>
                <TableCell className="pl-5 whitespace-normal">
                  <div className="font-medium text-foreground">{a.label}</div>
                  <div className="font-mono text-xs text-muted-foreground">{a.code}</div>
                </TableCell>
                <TableCell className="text-xs">{a.inputTypeLabel}</TableCell>
                <TableCell className="text-xs text-muted-foreground max-w-[260px] whitespace-normal wrap-anywhere">
                  {a.allowedValues.length ? a.allowedValues.join(", ") : "—"}
                </TableCell>
                <TableCell className="text-xs space-x-1">
                  {a.isMandatory && <StatusBadge label="Mandatory" tone="warning" />}
                  {a.isFilterable && <StatusBadge label="Filter" tone="info" />}
                  {!a.isMandatory && !a.isFilterable && <span className="text-muted-foreground">—</span>}
                </TableCell>
                <TableCell className="text-right pr-5">
                  <div className="flex justify-end gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => onEdit(a)}
                      aria-label={`Edit ${a.label}`}
                      className="h-8 w-8 p-0"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => onDelete(a)}
                      aria-label={`Delete ${a.label}`}
                      className="h-8 w-8 p-0 text-[var(--admin-danger-fg)] hover:bg-[var(--admin-danger-bg)] hover:text-[var(--admin-danger-fg)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
        </TableBody>
      </Table>
  );
}
