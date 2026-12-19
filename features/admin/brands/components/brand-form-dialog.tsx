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
import { FormDialog, FormField } from "@/components/admin/form-dialog";
import { SellerPicker, type PickerOption } from "@/components/admin/pickers";
import { clientValidationError } from "@/lib/admin-api";
import { brandsAdminService, type BrandInput } from "@/features/admin/brands/api.service";
import type { Brand, BrandDetail, BrandStatus } from "@/types/admin";

/** Create a brand, or edit one when `brand` is given. */
export function BrandFormDialog({
  brand,
  canPickSeller,
  onClose,
  onSaved,
}: {
  brand?: Brand | null;
  /** seller.kyc.read: needed to search sellers for a private label's owner. */
  canPickSeller: boolean;
  onClose: () => void;
  onSaved: (brand: BrandDetail) => void;
}) {
  const editing = Boolean(brand);
  const [name, setName] = React.useState(brand?.name ?? "");
  const [slug, setSlug] = React.useState(brand?.slug ?? "");
  const [description, setDescription] = React.useState(brand?.description ?? "");
  const [status, setStatus] = React.useState<BrandStatus>(brand?.status ?? "ACTIVE");
  const [owner, setOwner] = React.useState<PickerOption | null>(
    brand?.ownerSeller
      ? { id: brand.ownerSeller.id, label: brand.ownerSeller.displayName }
      : null
  );

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title={editing ? `Edit ${brand?.name}` : "New brand"}
      submitLabel={editing ? "Save changes" : "Create brand"}
      size="md"
      onSubmit={async () => {
        const trimmed = name.trim();
        if (trimmed.length < 2 || trimmed.length > 150) {
          throw clientValidationError({ name: "Name must be 2 to 150 characters." });
        }

        if (!editing) {
          const res = await brandsAdminService.create({
            name: trimmed,
            slug: slug.trim() || undefined,
            description: description.trim() || undefined,
            ownerSellerId: owner?.id,
          });
          toast.success(res.message || "Brand created.");
          onSaved(res.data);
          return;
        }

        // Send only what changed; null clears description / owner.
        const body: BrandInput = {};
        if (trimmed !== brand!.name) body.name = trimmed;
        if (slug.trim() && slug.trim() !== brand!.slug) body.slug = slug.trim();
        const desc = description.trim();
        if (desc !== (brand!.description ?? "")) body.description = desc || null;
        if (status !== brand!.status) body.status = status;
        const ownerId = owner?.id ?? null;
        if (ownerId !== (brand!.ownerSeller?.id ?? null)) body.ownerSellerId = ownerId;

        if (Object.keys(body).length === 0) {
          toast.info("Nothing changed.");
          return;
        }
        const res = await brandsAdminService.update(brand!.id, body);
        toast.success(res.message || "Brand updated.");
        onSaved(res.data);
      }}
    >
      <FormField label="Name" name="name" required>
        <Input id="name" value={name} maxLength={150} onChange={(e) => setName(e.target.value)} />
      </FormField>
      <FormField
        label="Slug"
        name="slug"
        hint={editing ? "Used in storefront links." : "Optional: made from the name when empty."}
      >
        <Input
          id="slug"
          value={slug}
          maxLength={160}
          onChange={(e) => setSlug(e.target.value.toLowerCase())}
          className="font-mono"
          placeholder="brand-name"
        />
      </FormField>
      <FormField label="Description" name="description">
        <Textarea
          id="description"
          rows={3}
          maxLength={2000}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        {editing && (
          <FormField label="Status" name="status">
            <Select value={status} onValueChange={(v) => setStatus(v as BrandStatus)}>
              <SelectTrigger id="status" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ACTIVE">Active</SelectItem>
                <SelectItem value="INACTIVE">Inactive</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
        )}
        <FormField
          label="Owner seller"
          name="ownerSellerId"
          className={editing ? undefined : "sm:col-span-2"}
          hint="Set for a private label (not possible while other sellers are approved for the brand). Empty means a marketplace brand."
        >
          {canPickSeller ? (
            <SellerPicker
              id="ownerSellerId"
              value={owner}
              onChange={setOwner}
              placeholder="No owner (marketplace)"
            />
          ) : (
            <Input id="ownerSellerId" value={owner?.label ?? "No owner (marketplace)"} disabled />
          )}
        </FormField>
      </div>
    </FormDialog>
  );
}
