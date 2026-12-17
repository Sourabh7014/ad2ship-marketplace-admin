"use client";

import * as React from "react";
import { toast } from "sonner";
import { Ban, PauseCircle, PlayCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FormDialog, FormField } from "@/components/admin/form-dialog";
import { clientValidationError, parseAdminApiError } from "@/lib/admin-api";
import { sellerKycService } from "@/features/admin/sellers/api.service";
import type { AccountStatus } from "@/types/admin";

interface SellerAccountActionsProps {
  sellerId: string;
  sellerName: string;
  accountStatus: AccountStatus;
  /** Called after any change, with the new account status. */
  onChanged: () => void;
}

/** Suspend, block or reactivate a seller account (seller.manage). */
export function SellerAccountActions({
  sellerId,
  sellerName,
  accountStatus,
  onChanged,
}: SellerAccountActionsProps) {
  const [dialog, setDialog] = React.useState<"restrict" | "reactivate" | null>(null);

  return (
    <>
      {accountStatus !== "BLOCKED" && (
        <Button
          type="button"
          variant="outline"
          onClick={() => setDialog("restrict")}
          className="h-9 border-[var(--admin-danger-border)] text-[var(--admin-danger-fg)] hover:bg-[var(--admin-danger-bg)] rounded-lg gap-1.5 text-[13px]"
        >
          {accountStatus === "ACTIVE" ? (
            <PauseCircle className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Ban className="h-4 w-4" aria-hidden="true" />
          )}
          {accountStatus === "ACTIVE" ? "Suspend / Block" : "Block"}
        </Button>
      )}
      {accountStatus !== "ACTIVE" && (
        <Button
          type="button"
          onClick={() => setDialog("reactivate")}
          className="h-9 bg-[#146C36] hover:bg-[#10572B] text-white rounded-lg gap-1.5 text-[13px]"
        >
          <PlayCircle className="h-4 w-4" aria-hidden="true" />
          Reactivate
        </Button>
      )}

      {dialog === "restrict" && (
        <RestrictDialog
          sellerId={sellerId}
          sellerName={sellerName}
          accountStatus={accountStatus}
          onClose={() => setDialog(null)}
          onChanged={onChanged}
        />
      )}
      {dialog === "reactivate" && (
        <ReactivateDialog
          sellerId={sellerId}
          sellerName={sellerName}
          onClose={() => setDialog(null)}
          onChanged={onChanged}
        />
      )}
    </>
  );
}

function RestrictDialog({
  sellerId,
  sellerName,
  accountStatus,
  onClose,
  onChanged,
}: {
  sellerId: string;
  sellerName: string;
  accountStatus: AccountStatus;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [status, setStatus] = React.useState<"SUSPENDED" | "BLOCKED">(
    accountStatus === "SUSPENDED" ? "BLOCKED" : "SUSPENDED"
  );
  const [reason, setReason] = React.useState("");

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title={status === "BLOCKED" ? "Block seller" : "Suspend seller"}
      description={sellerName}
      submitLabel={status === "BLOCKED" ? "Block seller" : "Suspend seller"}
      tone="danger"
      notice={
        status === "BLOCKED"
          ? "The account stays blocked until an admin reactivates it. The reason is saved in the seller's history."
          : "The account stays suspended until an admin reactivates it. The reason is saved in the seller's history."
      }
      onSubmit={async () => {
        if (!reason.trim()) throw clientValidationError({ reason: "Reason is required." });
        try {
          const res = await sellerKycService.suspendSeller(sellerId, { status, reason });
          toast.success(res.message || "Seller account updated.");
          onChanged();
        } catch (err) {
          const parsed = parseAdminApiError(err);
          if (parsed.code === "SELLER_ALREADY_IN_STATUS") onChanged();
          throw parsed;
        }
      }}
    >
      <FormField label="New status" name="status" required>
        <Select
          value={status}
          onValueChange={(v) => setStatus(v as "SUSPENDED" | "BLOCKED")}
        >
          <SelectTrigger id="status" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {accountStatus !== "SUSPENDED" && (
              <SelectItem value="SUSPENDED">Suspended</SelectItem>
            )}
            <SelectItem value="BLOCKED">Blocked</SelectItem>
          </SelectContent>
        </Select>
      </FormField>
      <FormField label="Reason" name="reason" required>
        <Textarea
          id="reason"
          rows={4}
          maxLength={1000}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Why is this account being restricted?"
        />
      </FormField>
    </FormDialog>
  );
}

function ReactivateDialog({
  sellerId,
  sellerName,
  onClose,
  onChanged,
}: {
  sellerId: string;
  sellerName: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [reason, setReason] = React.useState("");

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title="Reactivate seller"
      description={sellerName}
      submitLabel="Reactivate"
      tone="approve"
      notice="The account becomes ACTIVE again."
      onSubmit={async () => {
        try {
          const res = await sellerKycService.reactivateSeller(sellerId, { reason });
          toast.success(res.message || "Seller reactivated.");
          onChanged();
        } catch (err) {
          const parsed = parseAdminApiError(err);
          if (parsed.code === "SELLER_ALREADY_IN_STATUS") onChanged();
          throw parsed;
        }
      }}
    >
      <FormField label="Note" name="reason" hint="Optional. Saved in the account history.">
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
