"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { BookOpen, Scale, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { StatusBadge } from "@/components/admin/status-badge";
import { ErrorBanner } from "@/components/admin/error-banner";
import { AdminPaginationBar } from "@/components/admin/pagination-bar";
import { FormDialog, FormField } from "@/components/admin/form-dialog";
import {
  FilterSelect,
  ListEmpty,
  ListSkeleton,
  RefreshButton,
} from "@/components/admin/list-kit";
import { useAdminQuery } from "@/hooks/use-admin-query";
import { clientValidationError, parseAdminApiError } from "@/lib/admin-api";
import {
  formatDateTime,
  formatMoney,
  getStatusTone,
  humanizeEnum,
  toAmount,
} from "@/lib/admin-format";
import { sellerKycService } from "@/features/admin/sellers/api.service";
import { payoutsAdminService } from "@/features/admin/payouts/api.service";
import type { LedgerDirection, LedgerEntryType } from "@/types/admin";
import { cn } from "@/lib/utils";

const ENTRY_TYPES: LedgerEntryType[] = [
  "SALE",
  "COMMISSION",
  "FIXED_FEE",
  "SHIPPING_FEE",
  "COLLECTION_FEE",
  "GST_ON_FEES",
  "GST_TCS",
  "TDS_194O",
  "RETURN_REVERSAL",
  "CANCELLATION_PENALTY",
  "SLA_PENALTY",
  "ADJUSTMENT",
  "PAYOUT",
];

export function SellerLedgerTab({ sellerId }: { sellerId: string }) {
  const router = useRouter();
  const [entryType, setEntryType] = React.useState<LedgerEntryType | "">("");
  const [page, setPage] = React.useState(1);
  const [limit, setLimit] = React.useState(50);
  const [dialog, setDialog] = React.useState<"adjust" | "payout" | null>(null);

  const ledger = useAdminQuery(`${sellerId}:${entryType}:${page}:${limit}`, () =>
    sellerKycService.getLedger(sellerId, {
      entryType: entryType || undefined,
      page,
      limit,
    })
  );

  const summary = ledger.data?.data.summary;
  const entries = ledger.data?.data.entries ?? [];
  const meta = ledger.data?.meta;
  const payable = toAmount(summary?.payable) ?? 0;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { label: "Balance", value: summary?.balance, hint: "Everything credited minus debited" },
          { label: "Payable now", value: summary?.payable, hint: "Past its hold period, ready to pay" },
          { label: "On hold", value: summary?.onHold, hint: "Not yet eligible for payout" },
        ].map((card) => (
          <Card key={card.label} className="border-border/80 py-4 shadow-xs">
            <CardContent className="px-4 space-y-1">
              <p className="text-xs font-medium text-muted-foreground">{card.label}</p>
              <p className="text-xl font-bold tabular-nums text-foreground">
                {summary ? formatMoney(card.value) : "—"}
              </p>
              <p className="text-[11px] text-muted-foreground">{card.hint}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3">
        <FilterSelect
          value={entryType}
          onChange={(v) => {
            setEntryType(v as LedgerEntryType | "");
            setPage(1);
          }}
          options={ENTRY_TYPES.map((t) => ({ value: t, label: humanizeEnum(t) }))}
          allLabel="All entry types"
          ariaLabel="Filter ledger by entry type"
          className="sm:w-[220px]"
        />
        <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
          <RefreshButton loading={ledger.loading} onClick={ledger.reload} />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setDialog("adjust")}
            className="rounded-lg gap-1.5"
          >
            <Scale className="h-3.5 w-3.5" aria-hidden="true" />
            Adjust balance
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={!summary || payable <= 0}
            title={payable <= 0 ? "Nothing is payable right now" : undefined}
            onClick={() => setDialog("payout")}
            className="rounded-lg gap-1.5"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            Create payout
          </Button>
        </div>
      </div>

      {ledger.error && <ErrorBanner error={ledger.error} onRetry={ledger.reload} />}

      <Card className="border-border/80 py-0 overflow-hidden shadow-xs">
        {ledger.loading && !ledger.data ? (
          <ListSkeleton rows={5} />
        ) : entries.length === 0 ? (
          <ListEmpty
            icon={BookOpen}
            title="No ledger entries"
            description={entryType ? "No entries of this type." : "Nothing has been booked yet."}
          />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Entry</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Eligible</TableHead>
                  <TableHead>Reference / Note</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {entries.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell className="text-xs tabular-nums whitespace-nowrap">
                      {formatDateTime(e.createdAt)}
                    </TableCell>
                    <TableCell>
                      <div className="text-sm font-medium">{e.entryTypeLabel}</div>
                      <StatusBadge
                        label={e.directionLabel}
                        tone={getStatusTone(e.direction)}
                        className="mt-0.5"
                      />
                    </TableCell>
                    <TableCell
                      className={cn(
                        "text-right tabular-nums font-semibold",
                        e.direction === "CREDIT"
                          ? "text-emerald-700 dark:text-emerald-400"
                          : "text-rose-700 dark:text-rose-400"
                      )}
                    >
                      {e.direction === "DEBIT" ? "−" : "+"}
                      {formatMoney(e.amount)}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                      {formatDateTime(e.eligibleAt)}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground max-w-[280px] whitespace-normal wrap-anywhere">
                      {e.payoutId && (
                        <Link
                          href={`/admin/payouts/${e.payoutId}`}
                          className="text-primary hover:underline font-medium block"
                        >
                          Payout {e.payoutId.slice(0, 8)}
                        </Link>
                      )}
                      {e.returnRequestId && (
                        <Link
                          href={`/admin/returns/${e.returnRequestId}`}
                          className="text-primary hover:underline block"
                        >
                          Return {e.returnRequestId.slice(0, 8)}
                        </Link>
                      )}
                      {e.note || (!e.payoutId && !e.returnRequestId ? "—" : null)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>

      {meta && meta.total_items > 0 && (
        <AdminPaginationBar
          meta={meta}
          onPageChange={setPage}
          onPageSizeChange={(n) => {
            setLimit(n);
            setPage(1);
          }}
          itemLabel="entries"
        />
      )}

      {dialog === "adjust" && (
        <AdjustLedgerDialog
          sellerId={sellerId}
          onClose={() => setDialog(null)}
          onDone={ledger.reload}
        />
      )}
      {dialog === "payout" && (
        <CreatePayoutDialog
          sellerId={sellerId}
          payable={summary?.payable ?? "0"}
          onClose={() => setDialog(null)}
          onCreated={(id) => router.push(`/admin/payouts/${id}`)}
          onStale={ledger.reload}
        />
      )}
    </div>
  );
}

function AdjustLedgerDialog({
  sellerId,
  onClose,
  onDone,
}: {
  sellerId: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [direction, setDirection] = React.useState<LedgerDirection>("CREDIT");
  const [amount, setAmount] = React.useState("");
  const [note, setNote] = React.useState("");

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title="Adjust seller balance"
      submitLabel={direction === "CREDIT" ? "Credit seller" : "Debit seller"}
      tone={direction === "CREDIT" ? "approve" : "danger"}
      notice="Adds an ADJUSTMENT entry to the seller's ledger. It cannot be edited afterwards; book an opposite adjustment to undo it."
      onSubmit={async () => {
        const errors: Record<string, string> = {};
        if (!amount.trim()) errors.amount = "Amount is required.";
        else if ((toAmount(amount) ?? 0) <= 0) errors.amount = "Enter an amount above zero.";
        if (!note.trim()) errors.note = "Note is required.";
        if (Object.keys(errors).length) throw clientValidationError(errors);
        const res = await sellerKycService.adjustLedger(sellerId, { direction, amount, note });
        toast.success(res.message || "Ledger adjusted.");
        onDone();
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Direction" name="direction" required>
          <Select value={direction} onValueChange={(v) => setDirection(v as LedgerDirection)}>
            <SelectTrigger id="direction" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="CREDIT">Credit (seller gets money)</SelectItem>
              <SelectItem value="DEBIT">Debit (seller owes money)</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="Amount (₹)" name="amount" required hint="In rupees, e.g. 499 or 1,299.50">
          <Input
            id="amount"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00"
          />
        </FormField>
      </div>
      <FormField label="Note" name="note" required>
        <Textarea
          id="note"
          rows={3}
          maxLength={500}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Why is this adjustment being made?"
        />
      </FormField>
    </FormDialog>
  );
}

function CreatePayoutDialog({
  sellerId,
  payable,
  onClose,
  onCreated,
  onStale,
}: {
  sellerId: string;
  payable: string;
  onClose: () => void;
  onCreated: (payoutId: string) => void;
  onStale: () => void;
}) {
  const [note, setNote] = React.useState("");

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title="Create payout"
      submitLabel="Create payout"
      notice={`Creates a PENDING payout for the seller's whole payable balance (${formatMoney(payable)} now) to their verified bank account. Initiate and mark it paid from the payout page.`}
      onSubmit={async () => {
        try {
          const res = await payoutsAdminService.create({ sellerId, note });
          toast.success(res.message || "Payout created.");
          onCreated(res.data.id);
        } catch (err) {
          const parsed = parseAdminApiError(err);
          if (parsed.code === "PAYOUT_NOTHING_DUE") onStale();
          throw parsed;
        }
      }}
    >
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
