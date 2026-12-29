"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { googleMapsEnabled, loadGoogleMaps, onMapsAuthFailure } from "@/lib/google-maps";
import { createGoogleRadius } from "./google-radius";
import { warehouseAdminService } from "@/features/admin/warehouses/api.service";
import { ServiceAreasDialog } from "@/features/admin/warehouses/components/service-areas-dialog";
import { notifyAdminApiError } from "@/lib/admin-api";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import type { AdminWarehouse, ServiceArea } from "@/types/admin";
import { useAdminQuery } from "@/hooks/use-admin-query";
import { Button } from "@/components/ui/button";

const OpenRadiusMap = dynamic(() => import("./open-radius-map"), { ssr: false });
const RadiusMap = googleMapsEnabled ? GoogleRadiusMap : OpenRadiusMap;

function GoogleRadiusMap({ lat, lng, km }: { lat: number; lng: number; km: number }) {
  const box = useRef<HTMLDivElement>(null);
  const view = useRef<ReturnType<typeof createGoogleRadius> | null>(null);
  const distance = useRef(km);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    distance.current = km;
    view.current?.setDistance(km);
  }, [km]);

  useEffect(() => {
    let closed = false;
    const fail = () => { if (!closed) setFailed(true); };
    const timer = window.setTimeout(fail, 20000);
    const unsubscribe = onMapsAuthFailure(fail);
    void loadGoogleMaps().then(libraries => {
      if (closed || !box.current) return;
      view.current = createGoogleRadius(libraries, box.current, { lat, lng }, () => {
        window.clearTimeout(timer);
      });
      view.current.setDistance(distance.current);
    }).catch(fail);
    return () => {
      closed = true;
      window.clearTimeout(timer);
      unsubscribe();
      view.current?.remove();
      view.current = null;
    };
  }, [lat, lng]);

  return (
    <>
      <div ref={box} className="h-80 w-full overflow-hidden rounded-xl border" />
      {failed && <p role="alert">Map unavailable. You can still set the distance in kilometres.</p>}
    </>
  );
}

function QuickAreas({ warehouse }: { warehouse: AdminWarehouse }) {
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const query = useAdminQuery("quick-areas:" + warehouse.id, async () => {
    const response = await warehouseAdminService.getServiceAreas(warehouse.id);
    return response.data.filter((area) => area.deliveryType === "SAME_DAY");
  });

  async function toggle(area: ServiceArea, enabled: boolean) {
    if (busy) return;
    setBusy(area.id);
    try {
      const { data } = await warehouseAdminService.setQuickAreaStatus(
        warehouse.id, area.id, enabled,
      );
      query.setData((areas) => areas.map((row) => row.id === data.id ? data : row));
    } catch (error) {
      notifyAdminApiError(error);
      query.reload();
    } finally {
      setBusy(null);
    }
  }

  const areas = query.data ?? [];
  const matching = areas.filter((area) => area.pincode.startsWith(search));
  return (
    <div className="space-y-2 border-t pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong>Quick Drop PIN codes</strong>
        <Button type="button" variant="outline" disabled={!!busy} onClick={() => setEditing(true)}>
          Edit service areas
        </Button>
      </div>
      <ServiceAreasDialog warehouse={warehouse} open={editing}
        onOpenChange={(open) => {
          setEditing(open);
          if (!open) query.reload();
        }}
      />
      {query.error ? (
        <Button type="button" onClick={query.reload}>Retry loading PIN codes</Button>
      ) : !query.data ? (
        <p>Loading PIN codes…</p>
      ) : !areas.length ? (
        <p>No Quick Drop PIN codes configured for this warehouse.</p>
      ) : (
        <>
          <p className="text-muted-foreground">
            {areas.filter((a) => a.isActive).length} of {areas.length} active.
            Switches save immediately for this warehouse. Save the delivery limits separately.
          </p>
          <Input aria-label="Filter Quick Drop PIN codes" placeholder="Search PIN code"
            value={search} inputMode="numeric" maxLength={6}
            onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }}
            onChange={(e) => setSearch(e.target.value.replace(/\D/g, ""))} />
          <ul className="max-h-56 divide-y overflow-y-auto" aria-busy={!!busy || query.loading}>
            {matching.slice(0, 50).map((area) => (
              <li key={area.id} className="flex items-center gap-3 py-2">
                <span className="mr-auto font-medium tabular-nums">{area.pincode}</span>
                <span>{busy === area.id ? "Saving…" : area.isActive ? "Active" : "Paused"}</span>
                <Switch aria-label={`Quick Drop for ${area.pincode}`} checked={area.isActive}
                  disabled={!!busy || query.loading} onCheckedChange={(on) => toggle(area, on)} />
              </li>
            ))}
          </ul>
          {!matching.length && <p>No matching PIN codes.</p>}
          {matching.length > 50 && <p>Showing 50 of {matching.length}. Enter more digits to narrow the list.</p>}
        </>
      )}
    </div>
  );
}

export default function CoveragePreview({
  km,
  change,
}: {
  km: number;
  change: (value: string) => void;
}) {
  const [page, setPage] = useState(1);
  const [id, setId] = useState("");
  const query = useAdminQuery("coverage:" + page, () =>
    warehouseAdminService.listWarehouses({ sameDayStatus: "APPROVED", page, limit: 25 }),
  );
  if (query.error)
    return (
      <Button type="button" onClick={query.reload}>
        Retry loading warehouses
      </Button>
    );
  if (!query.data) return <p>Loading approved warehouses…</p>;
  const { items, link } = query.data;
  if (!items.length) return <p>No approved Quick Drop warehouses yet.</p>;
  const selected = items.find((w) => w.id === id) ?? items[0];
  return (
    <section className="space-y-3 rounded-xl border p-4 text-sm">
      <label className="block">
        Preview around an approved warehouse
        <select
          className="mt-2 block w-full rounded-lg border bg-background p-2"
          value={selected.id}
          onChange={(e) => setId(e.target.value)}
        >
          {items.map((w) => (
            <option key={w.id} value={w.id}>
              {w.warehouseName} · {w.city} · {w.pincode}
            </option>
          ))}
        </select>
      </label>
      {(link.next || link.prev) && (
        <div className="flex gap-2">
          <Button type="button" disabled={!link.prev} onClick={() => setPage(page - 1)}>
            Previous
          </Button>
          <Button type="button" disabled={!link.next} onClick={() => setPage(page + 1)}>
            Next
          </Button>
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        Saving changes the checkout radius for all warehouses. Delivery requires an active service PIN
        within this circle when distance checks apply. The city catalogue stays visible.
      </p>
      <label className="block">
        Maximum distance · {Number.isFinite(km) ? km : "—"} km
        <input
          type="range"
          className="block w-full"
          min="0.5"
          max="50"
          step="0.01"
          value={Number.isFinite(km) ? km : 0.5}
          onChange={(e) => change(e.target.value)}
        />
      </label>
      {selected.latitude == null || selected.longitude == null ? (
        <p>Warehouse coordinates are missing.</p>
      ) : km >= 0.5 && km <= 50 ? (
        <RadiusMap key={selected.id} lat={selected.latitude} lng={selected.longitude} km={km} />
      ) : (
        <p>Choose a distance between 0.5 and 50 km.</p>
      )}
      <QuickAreas key={selected.id} warehouse={selected} />
    </section>
  );
}
