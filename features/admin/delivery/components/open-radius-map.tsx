"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import { Map as MapLibre, Marker, NavigationControl, setWorkerUrl } from "maplibre-gl";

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

export default function RadiusMap({ lat, lng, km }: { lat: number; lng: number; km: number }) {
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
