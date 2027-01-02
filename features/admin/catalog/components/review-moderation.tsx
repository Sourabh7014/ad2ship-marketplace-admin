"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormDialog } from "@/components/admin/form-dialog";
import { ErrorBanner } from "@/components/admin/error-banner";
import { useAdminQuery } from "@/hooks/use-admin-query";
import { adminRequest } from "@/lib/admin-api";

type Review = {
  id: string;
  rating: number;
  comment: string;
  hidden: boolean;
  version: string;
};
type Page = { items: Review[]; total: number };
export function ReviewModeration({ productId }: { productId: string }) {
  const [page, setPage] = useState(1);
  const [item, setItem] = useState<Review | null>(null);
  const [reason, setReason] = useState("");
  const url = "/catalog/publication/" + productId + "/reviews";
  const { data, loading, reload, error } = useAdminQuery(
    url + page,
    async () =>
      (await adminRequest<Page>({ url, method: "GET", params: { page } })).data,
  );
  if (error) return <ErrorBanner error={error} onRetry={reload} />;
  return (
    <Card className="px-5 py-3 text-sm">
      <details>
        <summary className="cursor-pointer font-medium">
          Customer reviews {data && "(" + data.total + ")"}
        </summary>
        <Button
          className="my-2"
          size="sm"
          variant="outline"
          disabled={loading}
          onClick={reload}
        >
          Refresh
        </Button>
        {data?.items.map((review) => (
          <div
            key={review.id}
            className="flex items-center justify-between gap-4 border-t py-3"
          >
            <div className="min-w-0">
              <strong>
                {review.rating} / 5 · {review.hidden ? "Hidden" : "Public"}
              </strong>
              <p className="whitespace-pre-wrap break-words">
                {review.comment}
              </p>
            </div>
            <Button
              size="sm"
              variant="outline"
              disabled={loading}
              onClick={() => {
                setReason("");
                setItem(review);
              }}
            >
              {review.hidden ? "Restore" : "Hide"}
            </Button>
          </div>
        ))}
        {data && (page > 1 || data.total > 10) && (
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
      </details>
      {item && (
        <FormDialog
          open
          onOpenChange={() => setItem(null)}
          title={item.hidden ? "Restore this review?" : "Hide this review?"}
          notice="Only public reviews count towards the product rating."
          submitDisabled={!reason.trim()}
          submitLabel={item.hidden ? "Restore" : "Hide"}
          onSubmit={async () => {
            await adminRequest({
              url: url + "/" + item.id,
              method: "POST",
              data: {
                action: item.hidden ? "RESTORE" : "HIDE",
                version: item.version,
                reason: reason.trim(),
              },
            });
            reload();
          }}
        >
          <label className="grid gap-2 text-sm">
            Reason
            <textarea
              required
              maxLength={500}
              rows={3}
              className="rounded-md border p-2"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
        </FormDialog>
      )}
    </Card>
  );
}
