"use client";

import * as React from "react";
import { ChevronDown, BookOpenCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { FormDialog, FormField } from "@/components/admin/form-dialog";
import { ErrorBanner } from "@/components/admin/error-banner";
import { RefreshButton } from "@/components/admin/list-kit";
import { formatDateTime, formatMoney } from "@/lib/admin-format";
import { clientValidationError, parseAdminApiError } from "@/lib/admin-api";
import { useAdminQuery } from "@/hooks/use-admin-query";
import { ledgerModeApi, type Mode, type ReviewItem, type PostingSettings } from "../ledger-mode-api";

function ModeEditor({
  current,
  target,
  close,
  save,
}: {
  current: PostingSettings;
  target: Mode;
  close: () => void;
  save: (value: number) => Promise<void>;
}) {
  const [rate, setRate] = React.useState(current.feeTaxPercent?.toString() ?? "");
  const changing = target !== current.mode;
  const automatic = target === "AUTOMATIC";
  return (
    <FormDialog
      open
      onOpenChange={close}
      title={
        changing
          ? automatic
            ? "Switch to automatic posting?"
            : "Switch to manual posting?"
          : "Tax on seller fees"
      }
      description="Applies to all sellers and newly completed orders. Existing review items stay in the queue."
      notice={
        automatic
          ? "Eligible sales and deductions will post automatically. Bank payouts still need approval."
          : "Each new sale will wait for your approval. Returns will still reverse posted amounts after inspection."
      }
      submitLabel={changing ? (automatic ? "Enable automatic" : "Enable manual") : "Save rate"}
      onSubmit={async () => {
        if (!/^\d{1,3}(\.\d{1,2})?$/.test(rate.trim()) || Number(rate) > 100)
          throw clientValidationError({
            feeTaxPercent: "Enter a rate from 0 to 100 with up to two decimals.",
          });
        await save(Number(rate));
      }}
    >
      <FormField name="feeTaxPercent" label="Tax on commission and fixed fees (%)" required>
        <Input
          aria-label="Tax on fees"
          inputMode="decimal"
          placeholder="Enter the approved rate"
          value={rate}
          onChange={(e) => setRate(e.target.value)}
        />
      </FormField>
      <p className="text-xs text-muted-foreground">
        Commission rules and dated TCS and TDS rates come from Settings. Missing rates put an item in review.
      </p>
    </FormDialog>
  );
}

function ReviewDialog({
  row,
  close,
  submit,
}: {
  row: ReviewItem;
  close: () => void;
  submit: () => Promise<void>;
}) {
  return (
    <FormDialog
      open
      onOpenChange={close}
      title={row.issue ? "Recalculate this sale?" : "Post to seller ledger?"}
      description={row.seller + " · " + row.orderNumber}
      submitLabel={row.issue ? "Calculate" : "Post to ledger"}
      notice={
        row.issue
          ? "This checks the configured rates. Review the result before posting."
          : "This records the sale and deductions once. No bank transfer will be made."
      }
      onSubmit={submit}
    >
      <div className="text-sm">
        <strong>{row.title}</strong>
        <p>
          {row.sku} · {row.quantity} units · {row.returned} returned
        </p>
      </div>
      {row.issue ? (
        <p className="text-sm text-amber-700">{row.issue}</p>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-2 text-sm tabular-nums">
            <dt>Sale after returns</dt>
            <dd className="text-right">{formatMoney(row.gross)}</dd>
            <dt>Fees and deductions</dt>
            <dd className="text-right">{formatMoney(row.deductions)}</dd>
            <dt className="font-semibold">Net credit</dt>
            <dd className="text-right font-semibold">{formatMoney(row.net)}</dd>
          </dl>
          <p className="text-xs text-muted-foreground">
            Earliest payout eligibility · {formatDateTime(row.eligibleAt)}. Open returns can delay
            eligibility.
          </p>
        </>
      )}
    </FormDialog>
  );
}

export function LedgerMode() {
  const [page, setPage] = React.useState(1);
  const [expanded, setExpanded] = React.useState(false);
  const [target, setTarget] = React.useState<Mode | null>(null);
  const [item, setItem] = React.useState<ReviewItem | null>(null);
  const { data, loading, error, reload, setData } = useAdminQuery(
    "settlements-" + page,
    async () => (await ledgerModeApi.get(page)).data,
  );
  if (error) return <ErrorBanner error={error} onRetry={reload} />;
  if (!data) return <Card className="p-5 text-sm text-muted-foreground">Loading settlement mode…</Card>;
  const settings = data.settings;
  const automatic = settings.mode === "AUTOMATIC";
  const close = () => {
    setTarget(null);
    setItem(null);
  };
  const handleError = (err: unknown) => {
    const parsed = parseAdminApiError(err);
    if (parsed.code === "STATUS_CHANGED") {
      toast.error(parsed.message);
      close();
      reload();
      return;
    }
    throw parsed;
  };
  return (
    <Card className="gap-0 overflow-hidden border-border py-0">
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">
        <div className="min-w-0 flex-1 basis-72">
          <h2 className="flex items-center gap-2 font-semibold">
            <BookOpenCheck className="size-4 text-primary" aria-hidden="true" />
            Seller settlement mode
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {automatic
              ? "New eligible sales post to the ledger automatically."
              : "Review each new sale before it posts to the ledger."}{" "}
            Bank payouts stay manual.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span>All sellers</span>
            <button
              type="button"
              className="text-primary underline underline-offset-2"
              disabled={loading}
              onClick={() => setTarget(settings.mode)}
            >
              {settings.feeTaxPercent === null
                ? "Set tax on fees"
                : "Tax on fees · " + settings.feeTaxPercent + "%"}
            </button>
            {settings.updatedAt && <span>Updated {formatDateTime(settings.updatedAt)}</span>}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2.5 rounded-xl bg-muted px-3 py-2 text-sm">
            <span className={automatic ? "text-muted-foreground" : "font-semibold"}>Manual</span>
            <Switch
              aria-label="Automatic seller ledger posting"
              disabled={loading}
              checked={automatic}
              onCheckedChange={(enabled) => setTarget(enabled ? "AUTOMATIC" : "MANUAL")}
            />
            <span className={automatic ? "font-semibold" : "text-muted-foreground"}>Automatic</span>
          </div>
          <RefreshButton loading={loading} onClick={reload} />
        </div>
      </div>
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
        className="flex w-full items-center justify-between gap-2 border-t px-5 py-3 text-sm font-medium hover:bg-muted/50"
      >
        <span>Pending ledger review ({data.total})</span>
        <ChevronDown aria-hidden="true" className={expanded ? "size-4 rotate-180" : "size-4"} />
      </button>
      {expanded && (
        <div className="divide-y border-t px-5">
          {!data.items.length && (
            <p className="py-4 text-sm text-muted-foreground">No sales awaiting review.</p>
          )}
          {data.items.map((row) => (
            <div key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
              <div className="min-w-0 flex-1 basis-56 wrap-anywhere">
                <div className="font-medium">
                  {row.seller} · {row.orderNumber}
                </div>
                <p className="text-xs text-muted-foreground">
                  {row.sku} · {row.title} · {row.quantity} units
                </p>
                {row.issue && <p className="mt-1 text-xs text-amber-700">{row.issue}</p>}
              </div>
              <div className="flex items-center gap-4">
                {!row.issue && (
                  <div className="text-right">
                    <span className="text-xs text-muted-foreground">Net credit</span>
                    <p className="font-medium tabular-nums">{formatMoney(row.net)}</p>
                  </div>
                )}
                <Button
                  size="sm"
                  type="button"
                  variant="outline"
                  disabled={loading}
                  onClick={() => setItem(row)}
                >
                  {row.issue ? "Calculate" : "Review"}
                </Button>
              </div>
            </div>
          ))}
          {(page > 1 || data.total > 10) && (
            <div className="flex items-center justify-end gap-3 py-3 text-xs">
              <Button
                size="sm"
                variant="outline"
                disabled={loading || page === 1}
                onClick={() => setPage(page - 1)}
              >
                Previous
              </Button>
              Page {page}
              <Button
                size="sm"
                variant="outline"
                disabled={loading || page * 10 >= data.total}
                onClick={() => setPage(page + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </div>
      )}
      {target && (
        <ModeEditor
          current={settings}
          target={target}
          close={close}
          save={async (rate) => {
            try {
              const saved = await ledgerModeApi.save(target, rate, settings.version);
              setData((prev) => ({ ...prev, settings: saved.data }));
              toast.success(saved.message);
              reload();
            } catch (e) {
              handleError(e);
            }
          }}
        />
      )}
      {item && (
        <ReviewDialog
          row={item}
          close={close}
          submit={async () => {
            try {
              const result = await ledgerModeApi.review(item);
              if (result.data.issue) toast.error(result.data.issue);
              else
                toast.success(
                  item.issue
                    ? "Calculated. Review the amount before posting."
                    : "Posted to the seller ledger.",
                );
              if (!item.issue && data.items.length === 1 && page > 1) setPage(page - 1);
              else reload();
            } catch (e) {
              handleError(e);
            }
          }}
        />
      )}
    </Card>
  );
}
