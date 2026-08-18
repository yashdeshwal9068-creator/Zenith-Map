// ---------------------------------------------------------------------------
// main.js
// Boots the Cesium viewer and hands off to the feature modules. This is the
// only file that runs at load time — everything else exports functions that
// get called from here (or from ui.js's event wiring).
// ---------------------------------------------------------------------------

import { CONFIG } from "./config.js";
import { state } from "./state.js";
import { setViewInstant } from "./camera.js";
import { initSearchUI } from "./search.js";
import { initBookmarks } from "./bookmarks.js";
import { initMeasureHandler } from "./measure.js";
import { initWalkControls } from "./controls.js";
import { initUI, hideLoadingOverlay } from "./ui.js";

function showSetupNotice() {
  const overlay = document.getElementById("loadingOverlay");
  overlay.innerHTML = `
    <div class="setup-notice">
      <h2>One quick setup step</h2>
      <p>This site needs a free Cesium ion access token to load the globe and 3D data.</p>
      <ol>
        <li>Sign up at <a href="https://ion.cesium.com/signup" target="_blank" rel="noopener noreferrer">ion.cesium.com/signup</a> (free).</li>
        <li>Copy your default token from <a href="https://ion.cesium.com/tokens" target="_blank" rel="noopener noreferrer">ion.cesium.com/tokens</a>.</li>
        <li>Paste it into <code>js/config.js</code> as <code>CESIUM_ION_TOKEN</code>, then reload.</li>
      </ol>
      <p class="setup-notice-sub">Full walkthrough in README.md.</p>
    </div>`;
}

async function bootstrap() {
  if (!CONFIG.CESIUM_ION_TOKEN || CONFIG.CESIUM_ION_TOKEN.startsWith("PASTE_")) {
    showSetupNotice();
    return;
  }

  Cesium.Ion.defaultAccessToken = CONFIG.CESIUM_ION_TOKEN;

  const viewer = new Cesium.Viewer("cesiumContainer", {
    terrain: Cesium.Terrain.fromWorldTerrain(),
    timeline: false,
    animation: false,
    baseLayerPicker: false,
    geocoder: false,
    homeButton: false,
    sceneModePicker: false,
    navigationHelpButton: false,
    navigationInstructionsInitiallyVisible: false,
    fullscreenButton: false,
    infoBox: false,
    selectionIndicator: false,
    contextOptions: { webgl: { preserveDrawingBuffer: true } },
  });

  // Attribution stays visible — Cesium ion / Google / OSM all require it.
  viewer.scene.globe.depthTestAgainstTerrain = true;

  state.viewer = viewer;

  try {
    const buildings = await Cesium.createOsmBuildingsAsync();
    viewer.scene.primitives.add(buildings);
    state.osmBuildings = buildings;
  } catch (err) {
    console.error("OSM Buildings failed to load:", err);
  }

  setViewInstant(CONFIG.START_VIEW);

  initMeasureHandler();
  initWalkControls();
  initSearchUI();
  initBookmarks();
  initUI();

  hideLoadingOverlay();
}

bootstrap().catch((err) => {
  console.error(err);
  const overlay = document.getElementById("loadingOverlay");
  overlay.innerHTML = `
    <div class="setup-notice">
      <h2>Something went wrong loading the globe</h2>
      <p>Open the browser console for details. Double-check your Cesium ion token in <code>js/config.js</code>.</p>
    </div>`;
});
