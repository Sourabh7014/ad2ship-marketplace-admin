"use client";

import * as React from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormDialog, FormField } from "@/components/admin/form-dialog";
import { SellerPicker, type PickerOption } from "@/components/admin/pickers";
import { clientValidationError, parseAdminApiError } from "@/lib/admin-api";
import { formatMoney, isValidUuid, todayInIndia } from "@/lib/admin-format";
import { payoutsAdminService } from "@/features/admin/payouts/api.service";
import type { Payout, PayoutDetail } from "@/types/admin";

/** Creates a payout for a seller's whole payable balance. */
export function CreatePayoutDialog({
  canPickSeller,
  onClose,
  onCreated,
}: {
  /** seller.kyc.read: search sellers; otherwise paste the seller ID. */
  canPickSeller: boolean;
  onClose: () => void;
  onCreated: (payout: PayoutDetail) => void;
}) {
  const [seller, setSeller] = React.useState<PickerOption | null>(null);
  const [sellerIdText, setSellerIdText] = React.useState("");
  const [note, setNote] = React.useState("");

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title="Create payout"
      submitLabel="Create payout"
      notice="The payout covers the seller's whole payable balance and goes to their verified bank account. It starts as Pending."
      onSubmit={async () => {
        const sellerId = canPickSeller ? seller?.id : sellerIdText.trim();
        if (!sellerId) throw clientValidationError({ sellerId: "Choose a seller." });
        if (!isValidUuid(sellerId)) {
          throw clientValidationError({ sellerId: "Enter a valid seller ID." });
        }
        const res = await payoutsAdminService.create({ sellerId, note });
        toast.success(res.message || "Payout created.");
        onCreated(res.data);
      }}
    >
      <FormField label="Seller" name="sellerId" required>
        {canPickSeller ? (
          <SellerPicker id="sellerId" value={seller} onChange={setSeller} />
        ) : (
          <Input
            id="sellerId"
            value={sellerIdText}
            onChange={(e) => setSellerIdText(e.target.value)}
            placeholder="Seller UUID"
            className="font-mono"
          />
        )}
      </FormField>
      <FormField label="Note" name="note" hint="Optional.">
        <Textarea
          id="note"
          rows={3}
          maxLength={500}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </FormField>
    </FormDialog>
  );
}

export function MarkPaidDialog({
  payout,
  onClose,
  onDone,
  onStale,
}: {
  payout: Payout;
  onClose: () => void;
  onDone: (next: PayoutDetail) => void;
  onStale: () => void;
}) {
  const [utrNumber, setUtrNumber] = React.useState("");
  const [paidAt, setPaidAt] = React.useState(todayInIndia());

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title="Mark payout paid"
      description={`${formatMoney(payout.amount)} to ${payout.seller.displayName}`}
      submitLabel="Mark paid"
      tone="approve"
      notice="Record the bank transfer only after the money has left the account."
      onSubmit={async () => {
        if (!utrNumber.trim()) throw clientValidationError({ utrNumber: "UTR number is required." });
        try {
          const res = await payoutsAdminService.markPaid(payout.id, {
            utrNumber,
            paidAt: paidAt || undefined,
          });
          toast.success(res.message || "Payout marked paid.");
          onDone(res.data);
        } catch (err) {
          const parsed = parseAdminApiError(err);
          if (parsed.code === "PAYOUT_STATUS_NOT_ALLOWED") onStale();
          throw parsed;
        }
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="UTR number" name="utrNumber" required>
          <Input
            id="utrNumber"
            value={utrNumber}
            maxLength={40}
            onChange={(e) => setUtrNumber(e.target.value.toUpperCase())}
            className="font-mono"
          />
        </FormField>
        <FormField label="Paid on" name="paidAt" hint="Indian date.">
          <Input
            id="paidAt"
            type="date"
            value={paidAt}
            max={todayInIndia()}
            onChange={(e) => setPaidAt(e.target.value)}
          />
        </FormField>
      </div>
    </FormDialog>
  );
}
