"use client";

import * as React from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FormDialog, FormField, SwitchField } from "@/components/admin/form-dialog";
import { clientValidationError } from "@/lib/admin-api";
import {
  taxonomyAdminService,
  type AttributeInput,
  type CategoryInput,
  type CategorySizeGroupInput,
} from "@/features/admin/taxonomy/api.service";
import type {
  AttributeInputType,
  Category,
  CategoryAttribute,
  CategoryDetail,
  CategorySizeGroup,
  Gender,
  SizeGroup,
} from "@/types/admin";

// ── helpers ─────────────────────────────────────────────────────────────────

function toInt(value: string): number | undefined {
  if (value.trim() === "") return undefined;
  const n = Number(value);
  return Number.isInteger(n) ? n : NaN;
}

/** JSON text → object; "" → undefined (or null when `emptyAsNull`). Throws a field error. */
export function parseJsonObject(
  text: string,
  field: string,
  emptyAsNull = false
): Record<string, unknown> | null | undefined {
  if (!text.trim()) return emptyAsNull ? null : undefined;
  try {
    const value = JSON.parse(text);
    if (value && typeof value === "object" && !Array.isArray(value)) return value;
  } catch {
    // fall through
  }
  throw clientValidationError({ [field]: "Enter a JSON object, e.g. { \"columns\": [] }." });
}

export function jsonText(value: unknown): string {
  return value && typeof value === "object" ? JSON.stringify(value, null, 2) : "";
}

// ── Category ────────────────────────────────────────────────────────────────

/** Create a category under `parent` (none = main category), or edit `category`. */
export function CategoryFormDialog({
  category,
  parent,
  onClose,
  onSaved,
}: {
  category?: Category | null;
  parent?: { id: string; name: string; levelNumber: number } | null;
  onClose: () => void;
  onSaved: (detail: CategoryDetail) => void;
}) {
  const editing = Boolean(category);
  const [name, setName] = React.useState(category?.name ?? "");
  const [slug, setSlug] = React.useState(category?.slug ?? "");
  const [sortOrder, setSortOrder] = React.useState(
    category ? String(category.sortOrder ?? "") : ""
  );
  const [hsn, setHsn] = React.useState(category?.defaultHsnCode ?? "");
  const [isReturnable, setIsReturnable] = React.useState(category?.isReturnable ?? true);
  const [isExchangeable, setIsExchangeable] = React.useState(category?.isExchangeable ?? true);
  const [windowDays, setWindowDays] = React.useState(
    category?.returnWindowDays !== null && category?.returnWindowDays !== undefined
      ? String(category.returnWindowDays)
      : ""
  );
  const [isActive, setIsActive] = React.useState(category?.isActive ?? true);

  const title = editing
    ? `Edit ${category?.name}`
    : parent
      ? `New category under ${parent.name}`
      : "New main category";

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title={title}
      submitLabel={editing ? "Save changes" : "Create category"}
      size="lg"
      onSubmit={async () => {
        const errors: Record<string, string> = {};
        const trimmed = name.trim();
        if (trimmed.length < 2 || trimmed.length > 120) errors.name = "Name must be 2 to 120 characters.";
        const order = toInt(sortOrder);
        if (Number.isNaN(order)) errors.sortOrder = "Enter a whole number.";
        const days = toInt(windowDays);
        if (Number.isNaN(days) || (days !== undefined && (days < 0 || days > 90))) {
          errors.returnWindowDays = "Enter 0 to 90 days.";
        }
        const hsnCode = hsn.trim();
        if (hsnCode && !/^(\d{4}|\d{6}|\d{8})$/.test(hsnCode)) {
          errors.defaultHsnCode = "HSN must be 4, 6 or 8 digits.";
        }
        if (Object.keys(errors).length) throw clientValidationError(errors);

        const body: CategoryInput = {
          name: trimmed,
          slug: slug.trim() || undefined,
          sortOrder: order,
          isReturnable,
          isExchangeable,
          returnWindowDays: days,
        };

        if (editing) {
          const res = await taxonomyAdminService.updateCategory(category!.id, {
            ...body,
            // Clearing the field removes the HSN.
            defaultHsnCode: hsnCode || (category!.defaultHsnCode ? null : undefined),
            isActive,
          });
          toast.success(res.message || "Category updated.");
          onSaved(res.data);
        } else {
          const res = await taxonomyAdminService.createCategory({
            ...body,
            parentId: parent?.id,
            defaultHsnCode: hsnCode || undefined,
          });
          toast.success(res.message || "Category created.");
          onSaved(res.data);
        }
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Name" name="name" required>
          <Input id="name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
        </FormField>
        <FormField label="Slug" name="slug" hint="Optional: made from the name when empty.">
          <Input
            id="slug"
            value={slug}
            onChange={(e) => setSlug(e.target.value.toLowerCase())}
            className="font-mono"
          />
        </FormField>
        <FormField label="Default HSN code" name="defaultHsnCode" hint="4, 6 or 8 digits. Clear to remove.">
          <Input
            id="defaultHsnCode"
            inputMode="numeric"
            value={hsn}
            maxLength={8}
            onChange={(e) => setHsn(e.target.value.replace(/\D/g, ""))}
            className="font-mono"
          />
        </FormField>
        <FormField label="Sort order" name="sortOrder">
          <Input
            id="sortOrder"
            inputMode="numeric"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
          />
        </FormField>
        <FormField label="Return window (days)" name="returnWindowDays" hint="0 to 90.">
          <Input
            id="returnWindowDays"
            inputMode="numeric"
            value={windowDays}
            onChange={(e) => setWindowDays(e.target.value)}
          />
        </FormField>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <SwitchField
          label="Returnable"
          checked={isReturnable}
          onCheckedChange={setIsReturnable}
          name="isReturnable"
        />
        <SwitchField
          label="Exchangeable"
          checked={isExchangeable}
          onCheckedChange={setIsExchangeable}
          name="isExchangeable"
        />
        {editing && (
          <SwitchField
            label="Active"
            description="Turn off to retire this category without deleting it."
            checked={isActive}
            onCheckedChange={setIsActive}
            name="isActive"
          />
        )}
      </div>
    </FormDialog>
  );
}

// ── Attribute ───────────────────────────────────────────────────────────────

const INPUT_TYPES: { value: AttributeInputType; label: string }[] = [
  { value: "TEXT", label: "Text" },
  { value: "NUMBER", label: "Number" },
  { value: "SELECT", label: "Single choice" },
  { value: "MULTI_SELECT", label: "Multiple choice" },
  { value: "BOOLEAN", label: "Yes / No" },
];

export function AttributeFormDialog({
  categoryId,
  categoryName,
  attribute,
  onClose,
  onSaved,
}: {
  categoryId: string;
  categoryName: string;
  attribute?: CategoryAttribute | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const editing = Boolean(attribute);
  const [label, setLabel] = React.useState(attribute?.label ?? "");
  const [code, setCode] = React.useState(attribute?.code ?? "");
  const [inputType, setInputType] = React.useState<AttributeInputType>(attribute?.inputType ?? "TEXT");
  const [choices, setChoices] = React.useState((attribute?.allowedValues ?? []).join("\n"));
  const [isMandatory, setIsMandatory] = React.useState(attribute?.isMandatory ?? false);
  const [isFilterable, setIsFilterable] = React.useState(attribute?.isFilterable ?? false);
  const [sortOrder, setSortOrder] = React.useState(
    attribute ? String(attribute.sortOrder ?? "") : ""
  );
  const needsChoices = inputType === "SELECT" || inputType === "MULTI_SELECT";

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title={editing ? `Edit ${attribute?.label}` : `New attribute for ${categoryName}`}
      submitLabel={editing ? "Save changes" : "Add attribute"}
      size="lg"
      notice={
        editing
          ? "Code and input type cannot change. A choice already used by products cannot be removed."
          : "Subcategories inherit this attribute."
      }
      onSubmit={async () => {
        const errors: Record<string, string> = {};
        if (!label.trim()) errors.label = "Label is required.";
        if (!editing && !code.trim()) errors.code = "Code is required.";
        const allowedValues = choices
          .split(/\n|,/)
          .map((c) => c.trim())
          .filter(Boolean);
        if (needsChoices && allowedValues.length === 0) {
          errors.allowedValues = "Add at least one choice.";
        }
        const order = toInt(sortOrder);
        if (Number.isNaN(order)) errors.sortOrder = "Enter a whole number.";
        if (Object.keys(errors).length) throw clientValidationError(errors);

        const body: AttributeInput = {
          label: label.trim(),
          allowedValues: needsChoices ? allowedValues : undefined,
          isMandatory,
          isFilterable,
          sortOrder: order,
        };
        if (editing) {
          const res = await taxonomyAdminService.updateAttribute(attribute!.id, body);
          toast.success(res.message || "Attribute updated.");
        } else {
          const res = await taxonomyAdminService.createAttribute(categoryId, {
            ...body,
            code: code.trim(),
            inputType,
          });
          toast.success(res.message || "Attribute added.");
        }
        onSaved();
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Label" name="label" required>
          <Input
            id="label"
            value={label}
            maxLength={120}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Sleeve Length"
          />
        </FormField>
        <FormField
          label="Code"
          name="code"
          required={!editing}
          hint={editing ? undefined : '"Sleeve Length" is saved as sleeve_length.'}
        >
          <Input
            id="code"
            value={code}
            disabled={editing}
            maxLength={60}
            onChange={(e) => setCode(e.target.value)}
            className="font-mono"
          />
        </FormField>
        <FormField label="Input type" name="inputType" required={!editing}>
          <Select
            value={inputType}
            onValueChange={(v) => setInputType(v as AttributeInputType)}
            disabled={editing}
          >
            <SelectTrigger id="inputType" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {INPUT_TYPES.map((t) => (
                <SelectItem key={t.value} value={t.value}>
                  {t.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="Sort order" name="sortOrder">
          <Input
            id="sortOrder"
            inputMode="numeric"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
          />
        </FormField>
      </div>
      {needsChoices && (
        <FormField label="Choices" name="allowedValues" required hint="One per line (or comma separated).">
          <Textarea
            id="allowedValues"
            rows={5}
            value={choices}
            onChange={(e) => setChoices(e.target.value)}
            placeholder={"Full Sleeve\nHalf Sleeve\nSleeveless"}
          />
        </FormField>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <SwitchField
          label="Mandatory"
          description="Sellers must fill it in."
          checked={isMandatory}
          onCheckedChange={setIsMandatory}
          name="isMandatory"
        />
        <SwitchField
          label="Filterable"
          description="Shown as a storefront filter."
          checked={isFilterable}
          onCheckedChange={setIsFilterable}
          name="isFilterable"
        />
      </div>
    </FormDialog>
  );
}

// ── Category ↔ size group ───────────────────────────────────────────────────

const GENDERS: { value: Gender; label: string }[] = [
  { value: "MEN", label: "Men" },
  { value: "WOMEN", label: "Women" },
  { value: "BOYS", label: "Boys" },
  { value: "GIRLS", label: "Girls" },
  { value: "UNISEX", label: "Unisex" },
];
const ANY_GENDER = "__any__";

export function SizeGroupMappingDialog({
  categoryId,
  categoryName,
  mapping,
  onClose,
  onSaved,
}: {
  categoryId: string;
  categoryName: string;
  /** Edit this mapping; omit to attach a new size group. */
  mapping?: CategorySizeGroup | null;
  onClose: () => void;
  onSaved: (detail: CategoryDetail) => void;
}) {
  const editing = Boolean(mapping);
  const [groups, setGroups] = React.useState<SizeGroup[] | null>(null);
  const [sizeGroupId, setSizeGroupId] = React.useState(mapping?.sizeGroup.id ?? "");
  const [gender, setGender] = React.useState<Gender | "">(mapping?.gender ?? "");
  const [isDefault, setIsDefault] = React.useState(mapping?.isDefault ?? false);
  const [sortOrder, setSortOrder] = React.useState(mapping ? String(mapping.sortOrder ?? "") : "");
  const [chart, setChart] = React.useState(jsonText(mapping?.sizeChartConfig));

  React.useEffect(() => {
    if (editing) return;
    let active = true;
    taxonomyAdminService
      .listSizeGroups()
      .then((res) => {
        if (active) setGroups(res.data.sizeGroups ?? []);
      })
      .catch(() => {
        if (active) setGroups([]);
      });
    return () => {
      active = false;
    };
  }, [editing]);

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title={editing ? `Edit ${mapping?.sizeGroup.name}` : `Add size group to ${categoryName}`}
      submitLabel={editing ? "Save changes" : "Add size group"}
      size="lg"
      onSubmit={async () => {
        const errors: Record<string, string> = {};
        if (!editing && !sizeGroupId) errors.sizeGroupId = "Choose a size group.";
        const order = toInt(sortOrder);
        if (Number.isNaN(order)) errors.sortOrder = "Enter a whole number.";
        if (Object.keys(errors).length) throw clientValidationError(errors);
        // Clearing an existing override sends null: the size group's template applies again.
        const sizeChartConfig = parseJsonObject(
          chart,
          "sizeChartConfig",
          editing && Boolean(mapping?.sizeChartConfig)
        );

        if (editing) {
          const res = await taxonomyAdminService.updateSizeGroupMapping(mapping!.id, {
            isDefault,
            sortOrder: order,
            sizeChartConfig,
          });
          toast.success(res.message || "Size group updated.");
          onSaved(res.data);
        } else {
          const body: CategorySizeGroupInput = {
            sizeGroupId,
            gender: gender || undefined,
            isDefault,
            sortOrder: order,
            sizeChartConfig: sizeChartConfig ?? undefined,
          };
          const res = await taxonomyAdminService.attachSizeGroup(categoryId, body);
          toast.success(res.message || "Size group added.");
          onSaved(res.data);
        }
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Size group" name="sizeGroupId" required={!editing}>
          {editing ? (
            <Input id="sizeGroupId" value={`${mapping!.sizeGroup.name} (${mapping!.sizeGroup.code})`} disabled />
          ) : (
            <Select value={sizeGroupId} onValueChange={setSizeGroupId} disabled={!groups}>
              <SelectTrigger id="sizeGroupId" className="w-full">
                <SelectValue placeholder={groups ? "Choose a size group" : "Loading…"} />
              </SelectTrigger>
              <SelectContent>
                {(groups ?? []).map((g) => (
                  <SelectItem key={g.id} value={g.id} disabled={!g.isActive}>
                    {g.name} ({g.code}) · {g.sizes.length} sizes
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </FormField>
        <FormField label="Gender" name="gender" hint={editing ? "Fixed once added." : "Empty: every gender."}>
          <Select
            value={gender || ANY_GENDER}
            onValueChange={(v) => setGender(v === ANY_GENDER ? "" : (v as Gender))}
            disabled={editing}
          >
            <SelectTrigger id="gender" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ANY_GENDER}>All genders</SelectItem>
              {GENDERS.map((g) => (
                <SelectItem key={g.value} value={g.value}>
                  {g.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="Sort order" name="sortOrder">
          <Input
            id="sortOrder"
            inputMode="numeric"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
          />
        </FormField>
        <div className="sm:pt-5">
          <SwitchField
            label="Default for this category"
            checked={isDefault}
            onCheckedChange={setIsDefault}
            name="isDefault"
          />
        </div>
      </div>
      <FormField
        label="Size chart override (JSON)"
        name="sizeChartConfig"
        hint="Optional. Empty uses the size group's own template."
      >
        <Textarea
          id="sizeChartConfig"
          rows={6}
          value={chart}
          onChange={(e) => setChart(e.target.value)}
          className="font-mono text-xs"
          placeholder='{ "columns": ["Chest", "Length"], "unit": "IN" }'
        />
      </FormField>
    </FormDialog>
  );
}

/** Confirm-and-delete dialog used for categories, attributes, size groups and mappings. */
export function DeleteDialog({
  title,
  notice,
  onClose,
  onConfirm,
}: {
  title: string;
  notice?: string;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title={title}
      submitLabel="Delete"
      tone="danger"
      size="sm"
      notice={notice}
      onSubmit={onConfirm}
    />
  );
}
