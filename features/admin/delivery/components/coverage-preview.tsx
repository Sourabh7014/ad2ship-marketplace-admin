"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import { Map as MapLibre, Marker, NavigationControl, setWorkerUrl } from "maplibre-gl";
import { warehouseAdminService } from "@/features/admin/warehouses/api.service";
import { ServiceAreasDialog } from "@/features/admin/warehouses/components/service-areas-dialog";
import { notifyAdminApiError } from "@/lib/admin-api";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import type { AdminWarehouse, ServiceArea } from "@/types/admin";
import { useAdminQuery } from "@/hooks/use-admin-query";
import { Button } from "@/components/ui/button";

setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);

// Points on the same 6371 km sphere as the backend distance check.
function circle(lat: number, lng: number, km: number) {
  const rad = Math.PI / 180;
  const a = lat * rad;
  const d = km / 6371;
  return Array.from({ length: 97 }, (_, i) => {
    const b = ((i % 96) * 2 * Math.PI) / 96;
    const y = Math.asin(Math.sin(a) * Math.cos(d) + Math.cos(a) * Math.sin(d) * Math.cos(b));
    const x = Math.atan2(
      Math.sin(b) * Math.sin(d) * Math.cos(a),
      Math.cos(d) - Math.sin(a) * Math.sin(y),
    );
    return [lng + x / rad, y / rad];
  });
}

function RadiusMap({ lat, lng, km }: { lat: number; lng: number; km: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MapLibre | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!box.current) return;
    let view: MapLibre;
    try {
      view = new MapLibre({
        container: box.current,
        center: [lng, lat],
        zoom: 12,
        style: "https://tiles.openfreemap.org/styles/liberty",
        scrollZoom: false,
      });
    } catch {
      const errorTimer = window.setTimeout(() => setFailed(true), 0);
      return () => clearTimeout(errorTimer);
    }
    const timer = window.setTimeout(() => setFailed(true), 20000);
    view.addControl(new NavigationControl());
    new Marker().setLngLat([lng, lat]).addTo(view);
    view.once("load", () => {
      clearTimeout(timer);
      setFailed(false);
      view.addSource("coverage", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      view.addLayer({
        id: "radius",
        type: "fill",
        source: "coverage",
        paint: { "fill-color": "#087f67", "fill-opacity": 0.18 },
      });
      view.addLayer({
        id: "edge",
        type: "line",
        source: "coverage",
        paint: { "line-color": "#087f67", "line-width": 2 },
      });
      setMap(view);
    });
    return () => {
      clearTimeout(timer);
      view.remove();
    };
  }, [lat, lng]);
  useEffect(() => {
    if (!map) return;
    const ring = circle(lat, lng, km);
    map.getSource<import("maplibre-gl").GeoJSONSource>("coverage")?.setData({
      type: "Feature",
      properties: {},
      geometry: { type: "Polygon", coordinates: [ring] },
    });
    const xs = ring.map((p) => p[0]),
      ys = ring.map((p) => p[1]);
    map.fitBounds([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], {
      padding: 26,
      duration: 0,
    });
  }, [map, lat, lng, km]);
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
        Saving changes the maximum distance for all warehouses. Only active service PIN codes inside
        each circle can qualify when distance checks apply.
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
