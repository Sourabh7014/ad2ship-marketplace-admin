"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorBanner } from "@/components/admin/error-banner";
import { adminRequest } from "@/lib/admin-api";
import { useAdminQuery } from "@/hooks/use-admin-query";
import { formatMoney } from "@/lib/admin-format";

type Report = {
  total: number;
  flagged: number;
  paid: string;
  fees: string;
  checkedFees: number;
  flaggedFees: number;
  feeIssues: {
    id: string;
    orderNumber: string;
    entry: string;
    amount: string;
    expected: string;
  }[];
  items: {
    id: string;
    seller: string;
    status: string;
    amount: string;
    net: string;
    issue: string | null;
  }[];
};

export function Reconciliation() {
  const [page, setPage] = useState(1);
  const { data, loading, error, reload } = useAdminQuery(
    String(page),
    async () =>
      (
        await adminRequest<Report>({
          url: "/seller-settlements/reconciliation",
          method: "GET",
          params: { page },
        })
      ).data,
  );
  if (error) return <ErrorBanner error={error} onRetry={reload} />;
  if (!data)
    return <Card className="p-5 text-sm">Checking payout records…</Card>;
  return (
    <Card className="gap-3 p-5 text-sm">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="mr-auto font-semibold">
          Ledger reconciliation · {data.flagged} of {data.total} payouts flagged
        </h2>
        <Button size="sm" variant="outline" disabled={loading} onClick={reload}>
          Refresh
        </Button>
      </div>
      <div className="flex flex-wrap gap-x-8 gap-y-2">
        <span>
          Net booked fees <strong>{formatMoney(Number(data.fees))}</strong>
        </span>
        <span>
          Marked paid <strong>{formatMoney(Number(data.paid))}</strong>
        </span>
      </div>
      <p className="text-xs text-muted-foreground">
        All time. Fees include commission, fixed, shipping and collection
        charges after credits. Internal records only. Bank confirmation is
        separate.
      </p>
      <p className="text-xs text-muted-foreground">
        {data.flaggedFees} of {data.checkedFees} fee postings differ from their
        saved unit amounts. Entries without a unit breakdown are included in net
        fees only.
      </p>
      {data.flaggedFees > 0 && (
        <details open>
          <summary className="cursor-pointer text-destructive">
            Fee discrepancies · latest 10
          </summary>
          {data.feeIssues.map((row) => (
            <div key={row.id} className="flex flex-wrap gap-3 border-t py-2">
              <span>
                {row.orderNumber} · {row.entry}
              </span>
              <span>Booked {formatMoney(Number(row.amount))}</span>
              <span>Expected {formatMoney(Number(row.expected))}</span>
            </div>
          ))}
        </details>
      )}
      {data.total > 0 && (
        <details>
          <summary className="cursor-pointer">Review payouts</summary>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr>
                  {[
                    "Seller / payout",
                    "Status",
                    "Amount",
                    "Net debit",
                    "Check",
                  ].map((h) => (
                    <th className="py-3 pr-4" key={h}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.items.map((row) => (
                  <tr className="border-t" key={row.id}>
                    <td className="py-2 pr-4">
                      {row.seller}
                      <div className="text-muted-foreground">{row.id}</div>
                    </td>
                    <td>{row.status}</td>
                    <td>{formatMoney(Number(row.amount))}</td>
                    <td>{formatMoney(Number(row.net))}</td>
                    <td className={row.issue ? "text-destructive" : ""}>
                      {row.issue ?? "Matched"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {(page > 1 || data.total > 10) && (
            <div className="mt-3 flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={page === 1 || loading}
                onClick={() => setPage(page - 1)}
              >
                Previous
              </Button>{" "}
              Page {page}
              <Button
                size="sm"
                variant="outline"
                disabled={page * 10 >= data.total || loading}
                onClick={() => setPage(page + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </details>
      )}
    </Card>
  );
}
