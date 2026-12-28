import { test } from "node:test";
import assert from "node:assert/strict";
import type { GoogleLibraries } from "../../../../lib/google-maps";
import { createGoogleRadius } from "../components/google-radius";

test("a single warehouse map follows the coverage slider in metres and releases its overlays", () => {
  const center = { lat: 26.9124, lng: 75.7873 };
  const radii: number[] = [];
  const bounds: number[] = [];
  const removed: string[] = [];
  const libraries = {
    mapId: "test",
    maps: {
      Map: class {
        fitBounds(value: number) { bounds.push(value); }
      },
      Circle: class {
        constructor(options: { center: object }) { assert.deepEqual(options.center, center); }
        setRadius(metres: number) { radii.push(metres); }
        getBounds() { return radii.at(-1); }
        setMap(value: unknown) { if (value === null) removed.push("circle"); }
      },
    },
    markers: {
      AdvancedMarkerElement: class {
        constructor(options: { position: object }) { assert.deepEqual(options.position, center); }
        set map(value: unknown) { if (value === null) removed.push("pin"); }
      },
    },
    core: { event: { addListenerOnce: () => ({ remove: () => removed.push("listener") }) } },
  } as unknown as GoogleLibraries;
  const container = { replaceChildren: () => removed.push("map") } as unknown as HTMLElement;
  const view = createGoogleRadius(libraries, container, center, () => {});
  for (const km of [0.5, 3.75, 50]) view.setDistance(km);
  assert.deepEqual(radii, [500, 3750, 50000]);
  assert.deepEqual(bounds, radii);
  view.remove();
  assert.deepEqual(removed, ["listener", "pin", "circle", "map"]);
});
