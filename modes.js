// ---------------------------------------------------------------------------
// modes.js
// Switches between "explore" (terrain + OSM buildings) and "photoreal"
// (Google Photorealistic 3D Tiles). Leaving Street View for one of these
// modes is delegated to streetview.exitStreetView so all the panorama
// cleanup happens in one place.
// ---------------------------------------------------------------------------

import { state } from "./state.js";
import { ensureGoogleTileset, exitStreetView } from "./streetview.js";
import { syncCameraController } from "./camera.js";

export async function setMode(mode) {
  if (mode === state.mode) return;

  if (state.mode === "streetview") {
    await exitStreetView(mode);
    return; // exitStreetView already applied the target mode + fired the event
  }

  const viewer = state.viewer;
  if (!viewer) return;

  if (mode === "explore") {
    viewer.scene.globe.show = true;
    if (state.osmBuildings) state.osmBuildings.show = true;
    if (state.googleTileset) state.googleTileset.show = false;
  } else if (mode === "photoreal") {
    viewer.scene.globe.show = false;
    if (state.osmBuildings) state.osmBuildings.show = false;
    const tileset = await ensureGoogleTileset();
    tileset.show = true;
  }

  state.mode = mode;
  syncCameraController();
  document.dispatchEvent(new CustomEvent("app:modechange", { detail: { mode } }));
}
