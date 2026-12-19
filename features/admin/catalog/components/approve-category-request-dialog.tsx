"use client";

import * as React from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormDialog, FormField, SwitchField } from "@/components/admin/form-dialog";
import { CategoryPicker, type PickerOption } from "@/components/admin/pickers";
import { clientValidationError, parseAdminApiError } from "@/lib/admin-api";
import { catalogAdminService } from "@/features/admin/catalog/api.service";
import type { CategoryRequest } from "@/types/admin";

interface ApproveCategoryRequestDialogProps {
  request: CategoryRequest;
  /** catalog.taxonomy.manage: the parent can be changed with the category picker. */
  canPickParent: boolean;
  onClose: () => void;
  onDone: () => void;
}

/**
 * Approving adds the category to the catalog unless "Add to catalog" is off. The name and
 * parent default to the seller's proposal and can be corrected first.
 */
export function ApproveCategoryRequestDialog({
  request,
  canPickParent,
  onClose,
  onDone,
}: ApproveCategoryRequestDialogProps) {
  const [createCategory, setCreateCategory] = React.useState(true);
  const [categoryName, setCategoryName] = React.useState(request.proposedName);
  const [parent, setParent] = React.useState<PickerOption | null>(
    request.parentCategoryId
      ? {
          id: request.parentCategoryId,
          label: request.parentCategoryName || "Selected parent",
        }
      : null
  );
  const [reason, setReason] = React.useState("");

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title="Approve category request"
      description={`"${request.proposedName}" proposed by ${request.seller.displayName}`}
      submitLabel={createCategory ? "Approve & add category" : "Approve"}
      tone="approve"
      size="md"
      notice={
        createCategory
          ? "The category is created in the catalog as part of the approval."
          : "Only the decision is recorded. Add the category yourself under Catalog → Categories."
      }
      onSubmit={async () => {
        const name = categoryName.trim();
        if (createCategory && (name.length < 2 || name.length > 120)) {
          throw clientValidationError({
            categoryName: "Category name must be 2 to 120 characters.",
          });
        }
        try {
          const res = await catalogAdminService.decideCategoryRequest(request.id, {
            status: "APPROVED",
            reason: reason || undefined,
            createCategory,
            ...(createCategory
              ? {
                  categoryName: name !== request.proposedName ? name : undefined,
                  parentId:
                    parent && parent.id !== request.parentCategoryId ? parent.id : undefined,
                }
              : {}),
          });
          const created = res.data.createdCategory;
          toast.success(res.message || "Category request approved.", {
            description: created ? `Added as ${created.path}` : undefined,
          });
          onDone();
        } catch (err) {
          const parsed = parseAdminApiError(err);
          if (parsed.code === "REQUEST_ALREADY_DECIDED" || parsed.code === "STATUS_CHANGED") {
            onDone();
          }
          throw parsed;
        }
      }}
    >
      <SwitchField
        label="Add to catalog"
        description="Create the category now. Turn off to approve without creating it."
        checked={createCategory}
        onCheckedChange={setCreateCategory}
        name="createCategory"
      />

      {createCategory && (
        <>
          <FormField
            label="Category name"
            name="categoryName"
            required
            hint="Correct the spelling if needed. 2–120 characters."
          >
            <Input
              id="categoryName"
              value={categoryName}
              maxLength={120}
              onChange={(e) => setCategoryName(e.target.value)}
            />
          </FormField>

          <FormField
            label="Parent category"
            name="parentId"
            hint={
              !canPickParent
                ? "The seller's choice is used. Changing it needs catalog.taxonomy.manage."
                : request.parentCategoryId
                  ? "The seller's choice. Pick another parent to override it."
                  : "Empty adds it as a main (top-level) category."
            }
          >
            {canPickParent ? (
              <CategoryPicker
                id="parentId"
                value={parent}
                onChange={setParent}
                levels={["MASTER", "SUB"]}
                placeholder="Main category (no parent)"
                clearable={!request.parentCategoryId}
              />
            ) : (
              <Input
                id="parentId"
                value={request.parentCategoryName || "Main category (no parent)"}
                disabled
              />
            )}
          </FormField>
        </>
      )}

      <FormField label="Approval note" name="reason" hint="Optional.">
        <Textarea
          id="reason"
          rows={3}
          maxLength={1000}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </FormField>
    </FormDialog>
  );
}
