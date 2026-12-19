"use client";

import * as React from "react";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FormDialog, FormField } from "@/components/admin/form-dialog";
import { clientValidationError } from "@/lib/admin-api";
import { GENDER_OPTIONS } from "@/lib/admin-format";
import {
  catalogAdminService,
  type UpdateProductInput,
} from "@/features/admin/catalog/api.service";
import type { AdminProductDetail, Gender } from "@/types/admin";

type AttributeDefinition = AdminProductDetail["attributeDefinitions"][number];
type TriState = "DEFAULT" | "YES" | "NO";
type AttributeState = Record<string, string | string[]>;

interface ProductForm {
  title: string;
  gender: string;
  baseColour: string;
  description: string;
  hsnCode: string;
  countryOfOrigin: string;
  brandStyleCode: string;
  styleGroupCode: string;
  manufacturerDetails: string;
  packerDetails: string;
  importerDetails: string;
  isReturnable: TriState;
  isExchangeable: TriState;
  returnWindowDays: string;
  packageWeightGrams: string;
  packageLengthCm: string;
  packageBreadthCm: string;
  packageHeightCm: string;
}

const STYLE_GROUP_REGEX = /^[A-Z0-9][A-Z0-9_-]{0,59}$/;
const HSN_REGEX = /^(\d{4}|\d{6}|\d{8})$/;
const ONE_DECIMAL_REGEX = /^\d+(\.\d)?$/;
const UNSET = "__unset__";

const text = (value: string | null | undefined) => value ?? "";
const num = (value: number | string | null | undefined) =>
  value === null || value === undefined ? "" : String(value);
const tri = (value: boolean | null): TriState =>
  value === null ? "DEFAULT" : value ? "YES" : "NO";
const fromTri = (value: TriState): boolean | null =>
  value === "DEFAULT" ? null : value === "YES";

function formFromProduct(p: AdminProductDetail): ProductForm {
  return {
    title: p.title,
    gender: p.gender,
    baseColour: p.baseColour,
    description: text(p.description),
    hsnCode: text(p.hsnCode),
    countryOfOrigin: text(p.countryOfOrigin),
    brandStyleCode: text(p.brandStyleCode),
    styleGroupCode: text(p.styleGroupCode),
    manufacturerDetails: text(p.manufacturerDetails),
    packerDetails: text(p.packerDetails),
    importerDetails: text(p.importerDetails),
    isReturnable: tri(p.isReturnable),
    isExchangeable: tri(p.isExchangeable),
    returnWindowDays: num(p.returnWindowDays),
    packageWeightGrams: num(p.packageWeightGrams),
    packageLengthCm: num(p.packageLengthCm),
    packageBreadthCm: num(p.packageBreadthCm),
    packageHeightCm: num(p.packageHeightCm),
  };
}

function attributesFromProduct(
  defs: AttributeDefinition[],
  values: Record<string, unknown>
): AttributeState {
  const state: AttributeState = {};
  for (const def of defs) {
    const v = values?.[def.code];
    if (def.inputType === "MULTI_SELECT") {
      state[def.code] = Array.isArray(v)
        ? v.map(String)
        : v === undefined || v === null || v === ""
          ? []
          : [String(v)];
    } else if (def.inputType === "BOOLEAN") {
      state[def.code] = v === true ? "true" : v === false ? "false" : "";
    } else {
      state[def.code] = v === undefined || v === null ? "" : String(v);
    }
  }
  return state;
}

/** The form's product details as the API takes them; empty values are left out. */
function buildAttributes(
  defs: AttributeDefinition[],
  state: AttributeState,
  errors: Record<string, string>
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const def of defs) {
    const raw = state[def.code];
    if (Array.isArray(raw)) {
      if (raw.length) out[def.code] = raw;
      continue;
    }
    const value = (raw ?? "").trim();
    if (!value) continue;
    if (def.inputType === "NUMBER") {
      const n = Number(value);
      if (!Number.isFinite(n)) errors[`attributes.${def.code}`] = `${def.label} must be a number.`;
      else out[def.code] = n;
    } else if (def.inputType === "BOOLEAN") {
      out[def.code] = value === "true";
    } else {
      out[def.code] = value;
    }
  }
  return out;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-3 border-t border-border/70 pt-4 first:border-t-0 first:pt-0">
      <legend className="text-xs font-semibold text-foreground mb-1">{title}</legend>
      {children}
    </fieldset>
  );
}

function TriStateSelect({
  id,
  value,
  onChange,
}: {
  id: string;
  value: TriState;
  onChange: (value: TriState) => void;
}) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as TriState)}>
      <SelectTrigger id={id} className="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="DEFAULT">Product type default</SelectItem>
        <SelectItem value="YES">Yes</SelectItem>
        <SelectItem value="NO">No</SelectItem>
      </SelectContent>
    </Select>
  );
}

/**
 * Edit any seller's product (PATCH /products/:id). Only changed fields are sent. Brand,
 * product type, size chart, sizes and images are not here: the change runs as the seller.
 */
export function ProductEditDialog({
  product,
  onClose,
  onSaved,
}: {
  product: AdminProductDetail;
  onClose: () => void;
  onSaved: (product: AdminProductDetail) => void;
}) {
  const initial = React.useMemo(() => formFromProduct(product), [product]);
  const defs = React.useMemo(
    () => [...product.attributeDefinitions].sort((a, b) => a.sortOrder - b.sortOrder),
    [product.attributeDefinitions]
  );
  const initialAttributes = React.useMemo(
    () => attributesFromProduct(defs, product.attributes),
    [defs, product.attributes]
  );

  const [form, setForm] = React.useState<ProductForm>(initial);
  const [attributes, setAttributes] = React.useState<AttributeState>(initialAttributes);
  const hasSizes = product.variants.length > 0;
  const isLive = product.catalogStatus === "ACTIVE";

  const set =
    <K extends keyof ProductForm>(key: K) =>
    (value: ProductForm[K]) =>
      setForm((f) => ({ ...f, [key]: value }));

  const onSubmit = async () => {
    const errors: Record<string, string> = {};
    const body: UpdateProductInput = {};
    const changed = (key: keyof ProductForm) => form[key] !== initial[key];

    /** A column the API cannot clear: empty is refused once it had a value. */
    const required = (key: "title" | "baseColour" | "manufacturerDetails", label: string, min: number, max: number) => {
      if (!changed(key)) return;
      const v = form[key].trim();
      if (v.length < min || v.length > max)
        errors[key] = min > 1 ? `${label} must be ${min} to ${max} characters.` : `Enter the ${label.toLowerCase()} (up to ${max} characters).`;
      else body[key] = v;
    };
    /** Optional text: empty clears it. */
    const optional = (
      key: "description" | "brandStyleCode" | "packerDetails" | "importerDetails",
      label: string,
      max: number
    ) => {
      if (!changed(key)) return;
      const v = form[key].trim();
      if (v.length > max) errors[key] = `${label} can be at most ${max} characters.`;
      else body[key] = v || null;
    };
    const wholeNumber = (
      key: "returnWindowDays" | "packageWeightGrams",
      min: number,
      max: number
    ) => {
      if (!changed(key)) return;
      const v = form[key].trim();
      if (!v) return void (body[key] = null);
      const n = Number(v);
      if (!Number.isInteger(n) || n < min || n > max) errors[key] = `Enter a whole number from ${min} to ${max}.`;
      else body[key] = n;
    };
    const centimetres = (key: "packageLengthCm" | "packageBreadthCm" | "packageHeightCm") => {
      if (!changed(key)) return;
      const v = form[key].trim();
      if (!v) return void (body[key] = null);
      const n = Number(v);
      if (!ONE_DECIMAL_REGEX.test(v) || n < 0.1 || n > 99999.9)
        errors[key] = "Enter 0.1 to 99999.9 cm, at most one decimal.";
      else body[key] = n;
    };

    required("title", "Title", 3, 250);
    required("baseColour", "Colour", 1, 40);
    required("manufacturerDetails", "Manufacturer details", 1, 1000);
    optional("description", "Description", 5000);
    optional("brandStyleCode", "Brand style code", 100);
    optional("packerDetails", "Packer details", 1000);
    optional("importerDetails", "Importer details", 1000);

    if (changed("gender")) body.gender = form.gender as Gender;

    if (changed("hsnCode")) {
      const v = form.hsnCode.trim();
      if (!HSN_REGEX.test(v)) errors.hsnCode = "HSN must be 4, 6 or 8 digits.";
      else body.hsnCode = v;
    }
    if (changed("countryOfOrigin")) {
      const v = form.countryOfOrigin.trim().toUpperCase();
      if (!/^[A-Z]{2}$/.test(v)) errors.countryOfOrigin = "Enter a 2-letter country code, e.g. IN.";
      else body.countryOfOrigin = v;
    }
    if (changed("styleGroupCode")) {
      const v = form.styleGroupCode.trim().toUpperCase();
      if (v && !STYLE_GROUP_REGEX.test(v))
        errors.styleGroupCode = "Letters, digits, - and _ only (up to 60), starting with a letter or digit.";
      else body.styleGroupCode = v || null;
    }
    if (changed("isReturnable")) body.isReturnable = fromTri(form.isReturnable);
    if (changed("isExchangeable")) body.isExchangeable = fromTri(form.isExchangeable);
    wholeNumber("returnWindowDays", 0, 90);
    wholeNumber("packageWeightGrams", 1, 100000);
    centimetres("packageLengthCm");
    centimetres("packageBreadthCm");
    centimetres("packageHeightCm");

    const nextAttributes = buildAttributes(defs, attributes, errors);
    const before = buildAttributes(defs, initialAttributes, {});
    if (JSON.stringify(nextAttributes) !== JSON.stringify(before)) body.attributes = nextAttributes;

    if (Object.keys(errors).length) throw clientValidationError(errors);
    if (Object.keys(body).length === 0) {
      toast.info("Nothing changed.");
      return;
    }

    const res = await catalogAdminService.updateProduct(product.id, body);
    toast.success(res.message || "Product updated.");
    onSaved(res.data);
  };

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title={`Edit ${product.title}`}
      submitLabel="Save changes"
      size="xl"
      notice={
        <>
          You are changing {product.seller ? <strong>{product.seller.displayName}</strong> : "the seller"}
          &rsquo;s product; the change is recorded in the admin audit log. Brand, product type, size
          chart, sizes and images stay with the seller.
        </>
      }
      onSubmit={onSubmit}
    >
      <Section title="Basics">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Title" name="title" required className="sm:col-span-2">
            <Input id="title" value={form.title} maxLength={250} onChange={(e) => set("title")(e.target.value)} />
          </FormField>
          <FormField
            label="Gender"
            name="gender"
            required
            hint={hasSizes ? "Fixed while the product has sizes." : undefined}
          >
            <Select value={form.gender} onValueChange={set("gender")} disabled={hasSizes}>
              <SelectTrigger id="gender" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {GENDER_OPTIONS.map((g) => (
                  <SelectItem key={g.value} value={g.value}>
                    {g.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          <FormField label="Colour" name="baseColour" required>
            <Input
              id="baseColour"
              value={form.baseColour}
              maxLength={40}
              onChange={(e) => set("baseColour")(e.target.value)}
            />
          </FormField>
          <FormField label="Description" name="description" hint="Clear to remove." className="sm:col-span-2">
            <Textarea
              id="description"
              rows={4}
              maxLength={5000}
              value={form.description}
              onChange={(e) => set("description")(e.target.value)}
            />
          </FormField>
        </div>
      </Section>

      <Section title="Codes & compliance">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="HSN code" name="hsnCode" required hint="4, 6 or 8 digits.">
            <Input
              id="hsnCode"
              inputMode="numeric"
              maxLength={8}
              value={form.hsnCode}
              onChange={(e) => set("hsnCode")(e.target.value.replace(/\D/g, ""))}
              className="font-mono"
            />
          </FormField>
          <FormField label="Country of origin" name="countryOfOrigin" required hint="2-letter code, e.g. IN.">
            <Input
              id="countryOfOrigin"
              maxLength={2}
              value={form.countryOfOrigin}
              onChange={(e) => set("countryOfOrigin")(e.target.value.toUpperCase())}
              className="font-mono uppercase"
            />
          </FormField>
          <FormField label="Brand style code" name="brandStyleCode" hint="Clear to remove.">
            <Input
              id="brandStyleCode"
              maxLength={100}
              value={form.brandStyleCode}
              onChange={(e) => set("brandStyleCode")(e.target.value)}
              className="font-mono"
            />
          </FormField>
          <FormField
            label="Style group code"
            name="styleGroupCode"
            hint="Links the colours of one design. Clear to remove."
          >
            <Input
              id="styleGroupCode"
              maxLength={60}
              value={form.styleGroupCode}
              onChange={(e) => set("styleGroupCode")(e.target.value.toUpperCase())}
              className="font-mono uppercase"
            />
          </FormField>
          <FormField label="Manufacturer details" name="manufacturerDetails" required className="sm:col-span-2">
            <Textarea
              id="manufacturerDetails"
              rows={2}
              maxLength={1000}
              value={form.manufacturerDetails}
              onChange={(e) => set("manufacturerDetails")(e.target.value)}
            />
          </FormField>
          <FormField label="Packer details" name="packerDetails" hint="Clear to remove.">
            <Textarea
              id="packerDetails"
              rows={2}
              maxLength={1000}
              value={form.packerDetails}
              onChange={(e) => set("packerDetails")(e.target.value)}
            />
          </FormField>
          <FormField label="Importer details" name="importerDetails" hint="Clear to remove.">
            <Textarea
              id="importerDetails"
              rows={2}
              maxLength={1000}
              value={form.importerDetails}
              onChange={(e) => set("importerDetails")(e.target.value)}
            />
          </FormField>
        </div>
      </Section>

      <Section title="Returns">
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField label="Returnable" name="isReturnable">
            <TriStateSelect id="isReturnable" value={form.isReturnable} onChange={set("isReturnable")} />
          </FormField>
          <FormField label="Exchangeable" name="isExchangeable">
            <TriStateSelect id="isExchangeable" value={form.isExchangeable} onChange={set("isExchangeable")} />
          </FormField>
          <FormField label="Return window (days)" name="returnWindowDays" hint="0 to 90. Empty: product type default.">
            <Input
              id="returnWindowDays"
              inputMode="numeric"
              value={form.returnWindowDays}
              onChange={(e) => set("returnWindowDays")(e.target.value)}
            />
          </FormField>
        </div>
      </Section>

      <Section title="Package">
        <div className="grid gap-4 sm:grid-cols-4">
          <FormField label="Weight (g)" name="packageWeightGrams">
            <Input
              id="packageWeightGrams"
              inputMode="numeric"
              value={form.packageWeightGrams}
              onChange={(e) => set("packageWeightGrams")(e.target.value)}
            />
          </FormField>
          <FormField label="Length (cm)" name="packageLengthCm">
            <Input
              id="packageLengthCm"
              inputMode="decimal"
              value={form.packageLengthCm}
              onChange={(e) => set("packageLengthCm")(e.target.value)}
            />
          </FormField>
          <FormField label="Breadth (cm)" name="packageBreadthCm">
            <Input
              id="packageBreadthCm"
              inputMode="decimal"
              value={form.packageBreadthCm}
              onChange={(e) => set("packageBreadthCm")(e.target.value)}
            />
          </FormField>
          <FormField label="Height (cm)" name="packageHeightCm">
            <Input
              id="packageHeightCm"
              inputMode="decimal"
              value={form.packageHeightCm}
              onChange={(e) => set("packageHeightCm")(e.target.value)}
            />
          </FormField>
        </div>
      </Section>

      {defs.length > 0 && (
        <Section title="Product details">
          {isLive && (
            <p className="text-[11px] text-muted-foreground -mt-1">
              The product is active, so mandatory details cannot be left empty.
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            {defs.map((def) => (
              <AttributeInput
                key={def.id}
                def={def}
                value={attributes[def.code]}
                onChange={(value) => setAttributes((a) => ({ ...a, [def.code]: value }))}
              />
            ))}
          </div>
        </Section>
      )}
    </FormDialog>
  );
}

function AttributeInput({
  def,
  value,
  onChange,
}: {
  def: AttributeDefinition;
  value: string | string[] | undefined;
  onChange: (value: string | string[]) => void;
}) {
  const name = `attributes.${def.code}`;
  const id = `attr-${def.code}`;

  if (def.inputType === "MULTI_SELECT") {
    const picked = Array.isArray(value) ? value : [];
    return (
      <FormField label={def.label} required={def.isMandatory} className="sm:col-span-2" name={name}>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {def.allowedValues.map((choice) => {
            const choiceId = `${id}-${choice}`;
            return (
              <div key={choice} className="flex items-center gap-2">
                <Checkbox
                  id={choiceId}
                  checked={picked.includes(choice)}
                  onCheckedChange={(on) =>
                    onChange(on ? [...picked, choice] : picked.filter((c) => c !== choice))
                  }
                />
                <Label htmlFor={choiceId} className="text-xs font-normal">
                  {choice}
                </Label>
              </div>
            );
          })}
        </div>
      </FormField>
    );
  }

  const current = typeof value === "string" ? value : "";

  if (def.inputType === "SELECT" || def.inputType === "BOOLEAN") {
    const options =
      def.inputType === "BOOLEAN"
        ? [
            { value: "true", label: "Yes" },
            { value: "false", label: "No" },
          ]
        : def.allowedValues.map((v) => ({ value: v, label: v }));
    // A stored value no longer in the list stays visible so it is not lost silently.
    if (current && !options.some((o) => o.value === current))
      options.unshift({ value: current, label: `${current} (not in list)` });
    return (
      <FormField label={def.label} required={def.isMandatory} name={name}>
        <Select value={current || UNSET} onValueChange={(v) => onChange(v === UNSET ? "" : v)}>
          <SelectTrigger id={name} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={UNSET}>Not set</SelectItem>
            {options.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>
    );
  }

  return (
    <FormField label={def.label} required={def.isMandatory} name={name}>
      <Input
        id={name}
        inputMode={def.inputType === "NUMBER" ? "decimal" : undefined}
        maxLength={500}
        value={current}
        onChange={(e) => onChange(e.target.value)}
      />
    </FormField>
  );
}

/** Soft delete any seller's product (DELETE /products/:id). */
export function ProductDeleteDialog({
  product,
  onClose,
  onDeleted,
}: {
  product: AdminProductDetail;
  onClose: () => void;
  onDeleted: () => void;
}) {
  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title={`Delete ${product.title}?`}
      submitLabel="Delete product"
      tone="danger"
      size="md"
      notice={
        <>
          The product leaves the catalog and every listing on it is archived, including other
          sellers&rsquo; listings on an active product. Past orders keep their record. Not possible
          while units are reserved for open orders. The deletion is recorded in the admin audit
          log.
        </>
      }
      onSubmit={async () => {
        const res = await catalogAdminService.deleteProduct(product.id);
        toast.success(res.message || "Product deleted.");
        onDeleted();
      }}
    />
  );
}
