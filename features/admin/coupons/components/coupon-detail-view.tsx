"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Handshake, Package, Pencil, Power, ReceiptText } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AdminPageHeader } from "@/components/admin/page-header";
import { AdminPaginationBar } from "@/components/admin/pagination-bar";
import { DetailGrid, DetailSkeleton, InvalidIdCard, SectionCard } from "@/components/admin/detail-kit";
import { ErrorBanner } from "@/components/admin/error-banner";
import { FormDialog } from "@/components/admin/form-dialog";
import { ListEmpty, ListSkeleton, RefreshButton } from "@/components/admin/list-kit";
import { PermissionRequiredCard } from "@/components/admin/permission-card";
import { StatusBadge } from "@/components/admin/status-badge";
import { useUser } from "@/context/UserContext";
import { couponsAdminService } from "@/features/admin/coupons/api.service";
import { formatValidity } from "@/features/admin/settings/components/settings-shared";
import { useAdminList, useAdminQuery } from "@/hooks/use-admin-query";
import { notifyAdminApiError } from "@/lib/admin-api";
import {
  formatDateTime,
  formatMoney,
  formatPercent,
  getStatusTone,
  humanizeEnum,
  isValidUuid,
} from "@/lib/admin-format";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import { CouponFormDialog } from "./coupon-form-dialog";
import {
  AGREEMENT_TONE,
  CouponStateBadge,
  FUNDER_LABEL,
  SpendingBar,
  discountText,
  fundingText,
} from "./coupon-shared";
import type { Coupon } from "@/types/coupons";

/** What the estimate leaves out, in words. */
const NOT_INCLUDED: Record<string, string> = {
  GST_ON_FEES: "GST on fees",
  GST_TCS: "GST TCS",
  TDS_194O: "TDS 194-O",
  SHIPPING: "shipping charges",
  RETURNS: "returns",
};

const names = (refs: { name: string }[], all: string) =>
  refs.length ? refs.map((r) => r.name).join(", ") : all;

export function CouponDetailView({ id }: { id: string }) {
  const { user } = useUser();
  const canView = hasAdminPermission(user, ADMIN_PERMISSIONS.COUPON_READ);
  const canManage = hasAdminPermission(user, ADMIN_PERMISSIONS.COUPON_MANAGE);
  const canReview = hasAdminPermission(user, ADMIN_PERMISSIONS.COUPON_REVIEW);
  const [reason, setReason] = React.useState("");
  const [reviewing, setReviewing] = React.useState(false);
  const valid = isValidUuid(id);
  const [dialog, setDialog] = React.useState<"edit" | "turn" | null>(null);

  const query = useAdminQuery(valid && canView ? id : null, () => couponsAdminService.get(id));
  const coupon = query.data?.data ?? null;
  const replace = (next: Coupon) => query.setData((prev) => ({ ...prev, data: next }));

  if (!valid) return <InvalidIdCard backHref="/admin/coupons" backLabel="Coupons" what="coupon" />;
  if (user && !canView)
    return <PermissionRequiredCard permission="coupon.read" description="to view coupons." />;
  if (!coupon)
    return query.error ? (
      <div className="p-4 sm:p-6 max-w-[1500px] mx-auto">
        <ErrorBanner error={query.error} onRetry={query.reload} />
      </div>
    ) : (
      <DetailSkeleton />
    );

  const review = async (action: "approve" | "reject" | "suspend" | "cancel") => {
    if (reviewing || !reason.trim()) return;
    setReviewing(true);
    try {
      const response = await couponsAdminService.review(coupon.id, action, coupon.version, reason.trim());
      replace(response.data);
      setReason("");
      toast.success("Review saved");
    } catch (error) {
      notifyAdminApiError(error);
      query.reload();
    } finally {
      setReviewing(false);
    }
  };
  const sellersPay = coupon.funders.some((f) => f.type === "SELLER");
  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1500px] mx-auto">
      <AdminPageHeader
        backHref="/admin/coupons"
        backLabel="Coupons"
        title={coupon.code}
        description={coupon.title}
        actions={
          <>
            <CouponStateBadge state={coupon.state} />
            <RefreshButton loading={query.loading} onClick={query.reload} />
            {canManage && !coupon.ownerSellerId && (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setDialog("edit")}
                  className="gap-1.5 rounded-lg"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit
                </Button>
                <Button type="button" size="sm" onClick={() => setDialog("turn")} className="gap-1.5 rounded-lg">
                  <Power className="h-3.5 w-3.5" aria-hidden="true" />
                  {coupon.isActive ? "Turn off" : "Turn on"}
                </Button>
              </>
            )}
          </>
        }
      />

      {coupon.ownerSellerId && (
        <SectionCard title="Seller approval" description={coupon.suspended ? "Suspended by admin" : humanizeEnum(coupon.review ?? "DRAFT")}>
          <div className="space-y-3 text-sm">
            {coupon.reviewReason && <p className="break-words">{coupon.reviewReason}</p>}
            <p>Maximum seller commitment {formatMoney(coupon.totalBudget)}</p>
            {canReview && (coupon.review === "PENDING_REVIEW" || coupon.review === "APPROVED") && (
              <>
                <Input aria-label="Review reason" placeholder="Give the seller a reason" maxLength={500}
                  value={reason} onChange={(e) => setReason(e.target.value)} />
                <div className="flex flex-wrap gap-2">
                  {(coupon.review === "PENDING_REVIEW" || coupon.suspended) && (
                    <Button disabled={reviewing || !reason.trim()} onClick={() => review("approve")}>
                      {coupon.suspended ? "Lift suspension" : "Approve"}
                    </Button>
                  )}
                  {coupon.review === "PENDING_REVIEW" ? (
                    <Button variant="outline" disabled={reviewing || !reason.trim()} onClick={() => review("reject")}>Reject</Button>
                  ) : !coupon.suspended && (
                    <Button variant="outline" disabled={reviewing || !reason.trim()} onClick={() => review("suspend")}>Suspend</Button>
                  )}
                  <Button variant="outline" disabled={reviewing || !reason.trim()} onClick={() => {
                    if (window.confirm("Permanently cancel this coupon?")) void review("cancel");
                  }}>Cancel coupon</Button>
                </div>
              </>
            )}
          </div>
        </SectionCard>
      )}
      <SectionCard title="Terms" description={`Version ${coupon.version}. Orders keep the version they were placed with.`}>
        <DetailGrid
          columns={4}
          items={[
            { label: "Discount", value: discountText(coupon) },
            { label: "Smallest order", value: formatMoney(coupon.minOrderValue) },
            { label: "Paid by", value: fundingText(coupon) },
            { label: "Valid", value: formatValidity(coupon.startsAt, coupon.endsAt) },
            { label: "Sellers", value: names(coupon.sellers, "Every seller") },
            { label: "Brands", value: names(coupon.brands, "Every brand") },
            ...(["productIds", "variantIds", "listingIds", "collectionIds", "excludedProductIds", "excludedListingIds"] as const)
              .filter((key) => coupon[key]?.length)
              .map((key) => ({ label: key.replace(/([A-Z])/g, " $1"), value: coupon[key].join(", ") })),
            { label: "Categories", value: names(coupon.categories, "Every category") },
            {
              label: "Delivery",
              value: coupon.deliveryTypes.length
                ? coupon.deliveryTypes.map((t) => (t === "SAME_DAY" ? "Same-day" : "Standard")).join(", ")
                : "Every delivery type",
            },
            {
              label: "Payment",
              value: coupon.paymentMethods.length
                ? coupon.paymentMethods.map((m) => (m === "COD" ? "Cash on delivery" : "Online")).join(", ")
                : "Every payment method",
            },
            {
              label: "Uses",
              value: `${coupon.usedCount}${coupon.usageLimit === null ? "" : ` of ${coupon.usageLimit}`}`,
            },
            { label: "Uses per customer", value: coupon.usageLimitPerCustomer ?? "No limit" },
            {
              label: "Saving per customer",
              value: coupon.maxDiscountPerCustomer === null ? "No limit" : formatMoney(coupon.maxDiscountPerCustomer),
            },
            { label: "First order only", value: coupon.firstOrderOnly ? "Yes" : "No" },
            {
              label: "When an order is cancelled",
              value: !coupon.restoreOnCancel
                ? "The use is not given back"
                : coupon.restoreLimitPerCustomer === null
                  ? "The use is given back"
                  : `Given back up to ${coupon.restoreLimitPerCustomer} times per customer`,
            },
            { label: "Shown to shoppers", value: coupon.isListed ? "Yes" : "No, the code has to be typed" },
            coupon.description && { label: "Description", value: coupon.description, wide: true },
          ]}
        />
      </SectionCard>

      <Tabs defaultValue="impact" className="space-y-4">
        <TabsList>
          <TabsTrigger value="impact">Estimate</TabsTrigger>
          {sellersPay && <TabsTrigger value="agreements">Seller agreements</TabsTrigger>}
          <TabsTrigger value="budget">Budget</TabsTrigger>
          <TabsTrigger value="uses">Uses</TabsTrigger>
        </TabsList>
        <TabsContent value="impact">
          <ImpactTab coupon={coupon} />
        </TabsContent>
        {sellersPay && (
          <TabsContent value="agreements">
            <AgreementsTab coupon={coupon} canManage={canManage && !coupon.ownerSellerId} />
          </TabsContent>
        )}
        <TabsContent value="budget">
          <BudgetTab coupon={coupon} />
        </TabsContent>
        <TabsContent value="uses">
          <UsesTab coupon={coupon} />
        </TabsContent>
      </Tabs>

      {dialog === "edit" && (
        <CouponFormDialog coupon={coupon} onClose={() => setDialog(null)} onSaved={replace} />
      )}
      {dialog === "turn" && (
        <TurnDialog coupon={coupon} onClose={() => setDialog(null)} onDone={replace} />
      )}
    </div>
  );
}

/** Shows what is about to be spent before the coupon goes live. */
function TurnDialog({
  coupon,
  onClose,
  onDone,
}: {
  coupon: Coupon;
  onClose: () => void;
  onDone: (coupon: Coupon) => void;
}) {
  const on = !coupon.isActive;
  const impact = useAdminQuery(on ? `turn|${coupon.id}|${coupon.version}` : null, () =>
    couponsAdminService.impact(coupon.id, { limit: 1 })
  );
  const data = impact.data?.data;
  const sellersPay = coupon.funders.some((f) => f.type === "SELLER");
  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title={on ? `Turn on ${coupon.code}?` : `Turn off ${coupon.code}?`}
      submitLabel={on ? "Turn on" : "Turn off"}
      tone={on ? "approve" : "warning"}
      size="sm"
      notice={
        on
          ? "Shoppers can use it from its start date."
          : "New orders no longer get it. Orders that already used it keep their discount."
      }
      onSubmit={async () => {
        const res = await couponsAdminService.setActive(coupon.id, on);
        toast.success(res.message);
        onDone(res.data);
      }}
    >
      {on && (
        <DetailGrid
          items={[
            { label: "Discount", value: discountText(coupon) },
            { label: "Paid by", value: fundingText(coupon) },
            {
              label: "Campaign budget",
              value: coupon.totalBudget === null ? "No limit" : formatMoney(coupon.totalBudget),
            },
            { label: "Items covered", value: impact.data ? impact.data.meta.total_items : "…" },
            sellersPay && { label: "Sellers who agreed", value: data ? data.agreedSellers : "…" },
            sellersPay && {
              label: "They pay at most",
              value: data ? formatMoney(data.maxSellerCommitment) : "…",
            },
          ]}
        />
      )}
    </FormDialog>
  );
}

function ImpactTab({ coupon }: { coupon: Coupon }) {
  const [page, setPage] = React.useState(1);
  const [limit, setLimit] = React.useState(20);
  const query = useAdminQuery([coupon.id, coupon.version, page, limit].join("|"), () =>
    couponsAdminService.impact(coupon.id, { page, limit })
  );
  const data = query.data?.data;
  return (
    <SectionCard
      title="One unit of each item"
      description={
        data
          ? `An estimate, not a settlement. Left out: ${data.notIncluded.map((n) => NOT_INCLUDED[n] ?? humanizeEnum(n)).join(", ")}.${
              data.minOrderValue === null
                ? ""
                : ` The order has to reach ${formatMoney(data.minOrderValue)} first.`
            }`
          : "An estimate, not a settlement."
      }
    >
      {query.error && <ErrorBanner error={query.error} onRetry={query.reload} />}
      {!data ? (
        !query.error && <ListSkeleton />
      ) : data.items.length === 0 ? (
        <ListEmpty icon={Package} title="No items" description="No live item matches this coupon." />
      ) : (
        <div className="space-y-3">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Item</TableHead>
                  <TableHead className="text-right">Price</TableHead>
                  <TableHead className="text-right">Discount</TableHead>
                  <TableHead className="text-right">Customer pays</TableHead>
                  <TableHead className="text-right">Seller pays</TableHead>
                  <TableHead className="text-right">Ad2Ship pays</TableHead>
                  <TableHead className="text-right">Commission</TableHead>
                  <TableHead className="text-right">Seller receives</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.items.map((i) => (
                  <TableRow key={i.listingId}>
                    <TableCell className="max-w-[280px]">
                      <div className="font-medium whitespace-normal">{i.title}</div>
                      <div className="text-xs text-muted-foreground whitespace-normal">
                        {i.sellerName} · {i.size} · {i.sku}
                      </div>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{formatMoney(i.sellingPrice)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatMoney(i.customerDiscount)}</TableCell>
                    <TableCell className="text-right tabular-nums font-semibold">{formatMoney(i.customerPays)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatMoney(i.sellerContribution)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatMoney(i.platformContribution)}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {i.estimatedCommission === null ? "No rule" : formatMoney(i.estimatedCommission)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {i.estimatedReceivable === null ? "Not known" : formatMoney(i.estimatedReceivable)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <AdminPaginationBar
            meta={query.data!.meta}
            link={query.data!.link}
            onPageChange={setPage}
            onPageSizeChange={(n) => {
              setLimit(n);
              setPage(1);
            }}
            itemLabel="items"
          />
        </div>
      )}
    </SectionCard>
  );
}

function AgreementsTab({ coupon, canManage }: { coupon: Coupon; canManage: boolean }) {
  const [page, setPage] = React.useState(1);
  const [limit, setLimit] = React.useState(20);
  const [busy, setBusy] = React.useState<string | null>(null);
  const list = useAdminList([coupon.id, coupon.version, page, limit].join("|"), () =>
    couponsAdminService.agreements(coupon.id, { page, limit })
  );
  const open = new Set(
    list.items.filter((a) => a.status === "INVITED" || a.status === "ACCEPTED").map((a) => a.seller.id)
  );

  const invite = async (sellerId: string) => {
    setBusy(sellerId);
    try {
      const res = await couponsAdminService.invite(coupon.id, sellerId);
      toast.success(res.message);
      list.reload();
    } catch (err) {
      notifyAdminApiError(err);
    } finally {
      setBusy(null);
    }
  };

  return (
    <SectionCard
      title="Who agreed to pay"
      description="Only items of sellers who agreed to the present terms get the coupon. An agreement is never changed: new terms or another limit start a new one."
    >
      {list.error && <ErrorBanner error={list.error} onRetry={list.reload} />}
      {list.loading && !list.data ? (
        <ListSkeleton rows={3} />
      ) : list.items.length === 0 ? (
        <ListEmpty icon={Handshake} title="No agreements" />
      ) : (
        <div className="space-y-3">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Seller</TableHead>
                  <TableHead>Answer</TableHead>
                  <TableHead className="text-right">Version</TableHead>
                  <TableHead className="text-right">Share</TableHead>
                  <TableHead>Paid so far</TableHead>
                  <TableHead>Answered</TableHead>
                  <TableHead className="text-right">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.items.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell className="font-medium">{a.seller.name}</TableCell>
                    <TableCell className="max-w-[240px]">
                      <StatusBadge label={humanizeEnum(a.status)} tone={AGREEMENT_TONE[a.status]} />
                      {a.reason && (
                        <div className="mt-1 text-xs text-muted-foreground whitespace-normal">{a.reason}</div>
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{a.couponVersion}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatPercent(a.sharePercent)}</TableCell>
                    <TableCell>
                      {a.status === "ACCEPTED" && a.spending ? <SpendingBar spending={a.spending} /> : "—"}
                    </TableCell>
                    <TableCell className="text-xs tabular-nums whitespace-nowrap">
                      {formatDateTime(a.respondedAt)}
                    </TableCell>
                    <TableCell className="text-right">
                      {canManage && !open.has(a.seller.id) && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busy !== null}
                          onClick={() => invite(a.seller.id)}
                          className="h-8 rounded-lg text-xs"
                        >
                          Invite again
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <AdminPaginationBar
            meta={list.meta}
            link={list.link}
            onPageChange={setPage}
            onPageSizeChange={(n) => {
              setLimit(n);
              setPage(1);
            }}
            itemLabel="agreements"
          />
        </div>
      )}
    </SectionCard>
  );
}

function BudgetTab({ coupon }: { coupon: Coupon }) {
  const query = useAdminQuery(`${coupon.id}|${coupon.updatedAt}`, () => couponsAdminService.budget(coupon.id));
  const budgets = query.data?.data.budgets;
  return (
    <SectionCard
      title="Budget"
      description="Held: orders that are not paid yet. Given back: cancelled or returned. Left = limit − held − (spent − given back)."
      actions={<RefreshButton loading={query.loading} onClick={query.reload} />}
    >
      {query.error && <ErrorBanner error={query.error} onRetry={query.reload} />}
      {!budgets ? (
        !query.error && <ListSkeleton rows={3} />
      ) : budgets.length === 0 ? (
        <ListEmpty icon={ReceiptText} title="Nothing spent yet" description="Amounts appear with the first order." />
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Limit of</TableHead>
                <TableHead className="text-right">Held</TableHead>
                <TableHead className="text-right">Spent</TableHead>
                <TableHead className="text-right">Given back</TableHead>
                <TableHead className="text-right">Net</TableHead>
                <TableHead>Left</TableHead>
                <TableHead>Alerts</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {budgets.map((b) => (
                <TableRow key={b.id}>
                  <TableCell className="font-medium">
                    {b.seller?.name ?? b.label}
                    {b.kind === "SELLER" && <div className="text-xs text-muted-foreground">Agreed limit</div>}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{formatMoney(b.reserved)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatMoney(b.confirmed)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatMoney(b.reversed)}</TableCell>
                  <TableCell className="text-right tabular-nums font-semibold">{formatMoney(b.net)}</TableCell>
                  <TableCell>
                    <SpendingBar spending={b} />
                  </TableCell>
                  <TableCell className="text-xs tabular-nums">
                    {b.alerts.length ? b.alerts.map((a) => `${a.percent}%`).join(", ") : "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <p className="mt-3 text-xs text-muted-foreground">
        {coupon.funders
          .map(
            (f) =>
              `${FUNDER_LABEL[f.type]}: ${formatPercent(f.sharePercent)}${f.budget === null ? "" : `, at most ${formatMoney(f.budget)}`}`
          )
          .join(" · ")}
      </p>
    </SectionCard>
  );
}

const USE_LABEL = { RESERVED: "Waiting for payment", REDEEMED: "Used", RELEASED: "Given back" } as const;

function UsesTab({ coupon }: { coupon: Coupon }) {
  const [page, setPage] = React.useState(1);
  const [limit, setLimit] = React.useState(20);
  const list = useAdminList([coupon.id, page, limit].join("|"), () =>
    couponsAdminService.redemptions(coupon.id, { page, limit })
  );
  return (
    <SectionCard title="Orders that used it">
      {list.error && <ErrorBanner error={list.error} onRetry={list.reload} />}
      {list.loading && !list.data ? (
        <ListSkeleton rows={4} />
      ) : list.items.length === 0 ? (
        <ListEmpty icon={ReceiptText} title="Not used yet" />
      ) : (
        <div className="space-y-3">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Order</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead className="text-right">Discount</TableHead>
                  <TableHead className="text-right">Given back</TableHead>
                  <TableHead>Use</TableHead>
                  <TableHead>Placed</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.items.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>
                      <Link href={`/admin/orders/${r.order.id}`} className="font-mono text-xs hover:underline">
                        {r.order.orderNumber}
                      </Link>
                      <div className="text-xs text-muted-foreground">
                        {r.order.statusLabel} · version {r.couponVersion}
                      </div>
                    </TableCell>
                    <TableCell>{r.user.name ?? "—"}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatMoney(r.discountAmount)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatMoney(r.reversedAmount)}</TableCell>
                    <TableCell>
                      <StatusBadge label={USE_LABEL[r.status]} tone={r.status === "REDEEMED" ? "success" : getStatusTone(r.status)} />
                    </TableCell>
                    <TableCell className="text-xs tabular-nums whitespace-nowrap">{formatDateTime(r.createdAt)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <AdminPaginationBar
            meta={list.meta}
            link={list.link}
            onPageChange={setPage}
            onPageSizeChange={(n) => {
              setLimit(n);
              setPage(1);
            }}
            itemLabel="orders"
          />
        </div>
      )}
    </SectionCard>
  );
}
