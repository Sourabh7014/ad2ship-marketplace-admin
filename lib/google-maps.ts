import { importLibrary, setOptions } from "@googlemaps/js-api-loader";

const development = process.env.NODE_ENV === "development";
const demo = development && process.env.NEXT_PUBLIC_GOOGLE_MAPS_DEMO_KEY?.trim();
const key = demo || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?.trim();
const mapId = demo ? "DEMO_MAP_ID" : process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID?.trim() ||
  (development ? "DEMO_MAP_ID" : "");
export const googleMapsEnabled = Boolean(key && mapId);
let configured = false;
let authFailed = false;
const failureHandlers = new Set<() => void>();

// Each open map listens independently. An invalid key can be reported after the script loads.
export function onMapsAuthFailure(handler: () => void) {
  failureHandlers.add(handler);
  return () => failureHandlers.delete(handler);
}

export async function loadGoogleMaps() {
  if (!googleMapsEnabled || authFailed) throw new Error("Google Maps is unavailable");
  if (!configured) {
    const browser = window as Window & { gm_authFailure?: () => void };
    const previous = browser.gm_authFailure;
    browser.gm_authFailure = () => {
      authFailed = true;
      for (const handler of failureHandlers) handler();
      previous?.();
    };
    setOptions({ key, region: "IN", v: "weekly" });
    configured = true;
  }
  const [maps, markers, core] = await Promise.all([
    importLibrary("maps"), importLibrary("marker"), importLibrary("core"),
  ]);
  if (authFailed) throw new Error("Google Maps authentication failed");
  return { maps, markers, core, mapId };
}

export type GoogleLibraries = Awaited<ReturnType<typeof loadGoogleMaps>>;
