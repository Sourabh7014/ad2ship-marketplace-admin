import type { GoogleLibraries } from "@/lib/google-maps";

export function createGoogleRadius(
  { maps, markers, core, mapId }: GoogleLibraries,
  container: HTMLElement,
  center: google.maps.LatLngLiteral,
  ready: () => void,
) {
  const map = new maps.Map(container, {
    mapId, center, zoom: 12, scrollwheel: false, tilt: 0,
    mapTypeControl: false, streetViewControl: false, clickableIcons: false,
  });
  const marker = new markers.AdvancedMarkerElement({ map, position: center, title: "Warehouse" });
  const circle = new maps.Circle({
    center, map, fillColor: "#087f67", fillOpacity: 0.18,
    strokeColor: "#087f67", strokeWeight: 2, clickable: false,
  });
  const loaded = core.event.addListenerOnce(map, "idle", ready);
  return {
    setDistance(km: number) {
      circle.setRadius(km * 1000);
      const bounds = circle.getBounds();
      if (bounds) map.fitBounds(bounds, 26);
    },
    remove() {
      loaded.remove();
      marker.map = null;
      circle.setMap(null);
      container.replaceChildren();
    },
  };
}
