"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormDialog } from "@/components/admin/form-dialog";
import { ErrorBanner } from "@/components/admin/error-banner";
import { useAdminQuery } from "@/hooks/use-admin-query";
import { adminRequest } from "@/lib/admin-api";

type Submission = {
  id: string;
  title: string;
  colour: string;
  seller: string;
  version: string;
};
type Queue = {
  settings: { requireReview: boolean; version: number };
  total: number;
  items: Submission[];
};
type Action =
  | { mode: "MANUAL" | "AUTOMATIC"; version: number }
  | { item: Submission; decision: "APPROVE" | "REJECT" };
const url = "/catalog/publication";

export function PublicationQueue({
  canConfigure,
  onChange,
}: {
  canConfigure: boolean;
  onChange: () => void;
}) {
  const [page, setPage] = useState(1);
  const [action, setAction] = useState<Action | null>(null);
  const [reason, setReason] = useState("");
  const { data, error, reload, loading } = useAdminQuery(
    String(page),
    async () =>
      (await adminRequest<Queue>({ url, method: "GET", params: { page } }))
        .data,
  );
  if (error) return <ErrorBanner error={error} onRetry={reload} />;
  if (!data)
    return <Card className="p-5 text-sm">Loading product reviews…</Card>;
  const { requireReview, version } = data.settings;
  return (
    <Card className="gap-3 p-5 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto font-semibold">
          First publication · {requireReview ? "Manual review" : "Automatic"} ·{" "}
          {data.total} waiting
        </h2>
        <Button size="sm" variant="outline" disabled={loading} onClick={reload}>
          Refresh
        </Button>
        {canConfigure && (
          <Button
            size="sm"
            variant="outline"
            disabled={loading}
            onClick={() =>
              setAction({
                mode: requireReview ? "AUTOMATIC" : "MANUAL",
                version,
              })
            }
          >
            {requireReview ? "Switch to automatic" : "Require review"}
          </Button>
        )}
      </div>
      {data.items.map((item) => (
        <div
          key={item.id}
          className="flex items-center gap-2 flex-wrap border-t pt-3"
        >
          <div className="mr-auto">
            <Link
              className="font-medium underline underline-offset-4"
              href={"/admin/catalog/products/" + item.id}
            >
              {item.title}
            </Link>
            <p className="text-xs text-muted-foreground">
              {item.seller} · {item.colour}
            </p>
          </div>
          {(["REJECT", "APPROVE"] as const).map((decision) => (
            <Button
              key={decision}
              size="sm"
              variant={decision === "APPROVE" ? "default" : "outline"}
              disabled={loading}
              onClick={() => {
                setReason("");
                setAction({ item, decision });
              }}
            >
              {decision === "APPROVE" ? "Approve" : "Request changes"}
            </Button>
          ))}
        </div>
      ))}
      {(page > 1 || data.total > 10) && (
        <div className="flex items-center gap-2">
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
      {action &&
        ("mode" in action ? (
          <FormDialog
            open
            onOpenChange={() => setAction(null)}
            title={
              action.mode === "MANUAL"
                ? "Review new products before publication?"
                : "Allow automatic publication?"
            }
            notice="Applies to first publication requests from all sellers. Existing submissions stay in the review queue."
            submitLabel="Confirm"
            onSubmit={async () => {
              await adminRequest({
                url: url + "/mode",
                method: "POST",
                data: action,
              });
              reload();
            }}
          />
        ) : (
          <FormDialog
            open
            onOpenChange={() => setAction(null)}
            title={
              action.decision === "APPROVE"
                ? "Approve product?"
                : "Request changes?"
            }
            description={
              action.item.title +
              " · " +
              action.item.colour +
              " · " +
              action.item.seller
            }
            notice={
              action.decision === "REJECT"
                ? "The seller will see this reason."
                : "This activates the product. Sellers still need an active listing for each size."
            }
            submitLabel={
              action.decision === "APPROVE" ? "Approve" : "Send back"
            }
            submitDisabled={!reason.trim()}
            onSubmit={async () => {
              await adminRequest({
                url: url + "/" + action.item.id + "/decision",
                method: "POST",
                data: {
                  version: action.item.version,
                  decision: action.decision,
                  reason: reason.trim(),
                },
              });
              if (data.items.length === 1 && page > 1) setPage(page - 1);
              else reload();
              onChange();
            }}
          >
            <label className="grid gap-2 text-sm">
              Reason
              <textarea
                required
                value={reason}
                maxLength={500}
                onChange={(e) => setReason(e.target.value)}
                className="rounded-md border p-2"
                rows={3}
              />
            </label>
          </FormDialog>
        ))}
    </Card>
  );
}
