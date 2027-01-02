"use client";

import { useState } from "react";
import { useAdminQuery } from "@/hooks/use-admin-query";
import { adminRequest } from "@/lib/admin-api";
import { ErrorBanner } from "@/components/admin/error-banner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Stock = {
  total: number;
  items: {
    id: string; name: string; city: string; code: string; seller: string | null; status: string;
    onHand: number; reserved: number; safety: number; available: number; damaged: number;
  }[];
};

export function WarehouseStock({ refresh }: { refresh: number }) {
  const [page, setPage] = useState(1);
  const [q, setSearch] = useState("");
  const { data, loading, error, reload } = useAdminQuery(
    JSON.stringify([refresh, page, q]),
    async () => (await adminRequest<Stock>({
      url: "/sellers/inventory/warehouses", method: "GET", params: { page, limit: 10, q: q || undefined },
    })).data
  );
  return (
    <Card><CardContent className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">Warehouse stock</h2>
          <p className="text-xs text-muted-foreground">Current quantities across all SKUs, including empty warehouses</p>
        </div>
        <form className="flex gap-2" onSubmit={e => {
          e.preventDefault();
          setSearch(String(new FormData(e.currentTarget).get("q") || "").trim());
          setPage(1);
        }}>
          <Input name="q" type="search" maxLength={100} placeholder="Seller, warehouse or city" aria-label="Find a warehouse" />
          <Button variant="outline" type="submit">Search</Button>
        </form>
      </div>
      {error && <ErrorBanner error={error} onRetry={reload} />}
      {loading && <p role="status">Loading stock…</p>}
      {data && !error && <>
        {!data.items.length ? <p className="text-sm">No matching warehouses.</p> :
          <div className="overflow-x-auto">
            <table className="w-full whitespace-nowrap text-right text-sm tabular-nums">
              <thead className="text-xs text-muted-foreground"><tr>
                {["Warehouse", "On hand", "Reserved", "Safety stock", "Damaged", "Available"].map(h =>
                  <th key={h} className="px-3 pb-2 first:pl-0 first:text-left">{h}</th>)}
              </tr></thead>
              <tbody>{data.items.map(row => (
                <tr key={row.id} className="border-t">
                  <th scope="row" className="py-2 pr-3 text-left font-medium">
                    {row.name} · {row.city}
                    <div className="text-xs font-normal text-muted-foreground">{row.seller ?? "Platform"} · {row.code} · {row.status}</div>
                  </th>
                  <td className="px-3">{row.onHand}</td>
                  <td className="px-3">{row.reserved}</td>
                  <td className="px-3">{row.safety}</td>
                  <td className="px-3">{row.damaged}</td>
                  <td className="px-3 font-semibold">{row.available}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>}
        {(page > 1 || data.total > 10) && <div className="flex items-center justify-end gap-3 text-xs">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
          Page {page} · {data.total} warehouses
          <Button size="sm" variant="outline" disabled={page * 10 >= data.total} onClick={() => setPage(page + 1)}>Next</Button>
        </div>}
      </>}
    </CardContent></Card>
  );
}
