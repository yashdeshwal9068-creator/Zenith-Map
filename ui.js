// ---------------------------------------------------------------------------
// ui.js
// Wires every button/panel in index.html to the feature modules, and owns
// the small pieces of "chrome": compass, coordinate HUD, toasts, settings,
// help modal, fullscreen, and screenshot export.
// ---------------------------------------------------------------------------

import { state } from "./state.js";
import { CONFIG } from "./config.js";
import { flyTo, resetNorth, getHeadingDegrees } from "./camera.js";
import { setMode } from "./modes.js";
import { setMeasureMode, clearMeasurements } from "./measure.js";
import { toggleWalkMode } from "./controls.js";
import { enterStreetView, exitStreetView, stepStreetView, toggleStreetViewContext } from "./streetview.js";

let toastTimer = null;

function $(id) {
  return document.getElementById(id);
}

// --- Toasts ------------------------------------------------------------

function showToast(message) {
  const el = $("toast");
  el.textContent = message;
  el.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("visible"), 3800);
}

// --- Mode-aware UI state -------------------------------------------------

function updateModeUI(mode) {
  document.body.dataset.mode = mode;

  document.querySelectorAll(".mode-btn[data-mode]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.mode === mode);
  });

  const isStreetView = mode === "streetview";
  $("streetViewHereBtn").classList.toggle("active", isStreetView);
  $("streetViewPanel").classList.toggle("hidden", !isStreetView);

  document.querySelectorAll("#measureTools button").forEach((btn) => {
    btn.disabled = isStreetView && !state.googleTileset?.show;
  });
  $("walkModeBtn").disabled = isStreetView;
}

// --- Compass ---------------------------------------------------------------

function initCompass() {
  const needle = $("compassNeedle");
  state.viewer.scene.postRender.addEventListener(() => {
    const heading = getHeadingDegrees();
    needle.style.transform = `rotate(${-heading}deg)`;
  });
  $("compassBtn").addEventListener("click", resetNorth);
}

// --- Coordinate HUD ----------------------------------------------------

function initCoordsHud() {
  const readout = $("coordsReadout");
  const handler = new Cesium.ScreenSpaceEventHandler(state.viewer.scene.canvas);
  handler.setInputAction((movement) => {
    const viewer = state.viewer;
    let cartesian = viewer.scene.pickPositionSupported
      ? viewer.scene.pickPosition(movement.endPosition)
      : undefined;
    if (!Cesium.defined(cartesian)) {
      cartesian = viewer.camera.pickEllipsoid(movement.endPosition, viewer.scene.globe.ellipsoid);
    }
    if (!Cesium.defined(cartesian)) {
      readout.textContent = "—";
      return;
    }
    const carto = Cesium.Cartographic.fromCartesian(cartesian);
    const lon = Cesium.Math.toDegrees(carto.longitude).toFixed(5);
    const lat = Cesium.Math.toDegrees(carto.latitude).toFixed(5);
    const elev = carto.height.toFixed(0);
    readout.textContent = `Lon ${lon}°  ·  Lat ${lat}°  ·  Elev ${elev} m`;
  }, Cesium.ScreenSpaceEventType.MOUSE_MOVE);
}

// --- Panels (places drawer / settings) ---------------------------------

function initPanelToggles() {
  $("placesToggle").addEventListener("click", () => {
    $("placesPanel").classList.toggle("hidden");
  });
  $("settingsToggle").addEventListener("click", () => {
    $("settingsPanel").classList.toggle("hidden");
  });
}

// --- Settings: lighting / time / exaggeration / units / fullscreen / screenshot

function initSettings() {
  const viewer = state.viewer;

  $("lightingToggle").addEventListener("change", (e) => {
    viewer.scene.globe.enableLighting = e.target.checked;
  });

  $("timeSlider").addEventListener("input", (e) => {
    const hours = parseFloat(e.target.value);
    const now = new Date();
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0));
    date.setUTCMinutes(hours * 60);
    viewer.clock.currentTime = Cesium.JulianDate.fromDate(date);
  });

  $("exaggerationSlider").addEventListener("input", (e) => {
    viewer.scene.verticalExaggeration = parseFloat(e.target.value);
  });

  document.querySelectorAll(".units-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.units = btn.dataset.units;
      document.querySelectorAll(".units-btn").forEach((b) => b.classList.toggle("active", b === btn));
    });
  });

  $("fullscreenBtn").addEventListener("click", () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
  });

  $("screenshotBtn").addEventListener("click", () => {
    viewer.render();
    const link = document.createElement("a");
    link.download = `explorer-view-${Date.now()}.png`;
    link.href = viewer.scene.canvas.toDataURL("image/png");
    link.click();
  });
}

// --- Mode buttons + Street View Here + Locate + Home --------------------

function initTopControls() {
  document.querySelectorAll(".mode-btn[data-mode]").forEach((btn) => {
    btn.addEventListener("click", () => setMode(btn.dataset.mode));
  });

  $("streetViewHereBtn").addEventListener("click", () => {
    const viewer = state.viewer;
    const canvas = viewer.scene.canvas;
    const center = new Cesium.Cartesian2(canvas.clientWidth / 2, canvas.clientHeight / 2);
    const cartesian =
      (viewer.scene.pickPositionSupported && viewer.scene.pickPosition(center)) ||
      viewer.camera.pickEllipsoid(center, viewer.scene.globe.ellipsoid);
    if (!Cesium.defined(cartesian)) {
      showToast("Center the map on some ground first, then try again.");
      return;
    }
    const carto = Cesium.Cartographic.fromCartesian(cartesian);
    enterStreetView(Cesium.Math.toDegrees(carto.longitude), Cesium.Math.toDegrees(carto.latitude));
  });

  $("locateBtn").addEventListener("click", () => {
    if (!navigator.geolocation) {
      showToast("Geolocation isn't available in this browser.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { longitude: lon, latitude: lat } = pos.coords;
        if (state.mode === "streetview") {
          enterStreetView(lon, lat);
        } else {
          flyTo({ lon, lat, height: 1200, pitch: -35, duration: 2.4 });
        }
      },
      () => showToast("Couldn't get your location. Check browser permissions."),
      { enableHighAccuracy: true, timeout: 8000 }
    );
  });

  $("homeBtn").addEventListener("click", async () => {
    if (state.mode === "streetview") {
      await exitStreetView("explore");
    }
    flyTo({ ...CONFIG.START_VIEW, duration: 2.4 });
  });
}

// --- Measurement toolbar -------------------------------------------------

function initMeasureToolbar() {
  const buttons = document.querySelectorAll("#measureTools button[data-measure]");
  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const alreadyActive = btn.classList.contains("active");
      buttons.forEach((b) => b.classList.remove("active"));
      if (alreadyActive) {
        setMeasureMode(null);
      } else {
        btn.classList.add("active");
        setMeasureMode(btn.dataset.measure);
      }
    });
  });

  $("measureClear").addEventListener("click", () => {
    clearMeasurements();
    buttons.forEach((b) => b.classList.remove("active"));
  });

  document.addEventListener("app:measure", (e) => {
    $("measureResult").textContent = e.detail.text || "";
  });
}

// --- Walk mode button ------------------------------------------------------

function initWalkButton() {
  const btn = $("walkModeBtn");
  btn.addEventListener("click", toggleWalkMode);
  document.addEventListener("app:walkmodechange", (e) => {
    btn.classList.toggle("active", e.detail.active);
    btn.textContent = e.detail.active ? "🚶 Walking (Esc to stop)" : "🚶 Walk Mode";
  });
}

// --- Street View panel: step arrows + context toggle + exit -------------

function initStreetViewPanel() {
  document.querySelectorAll("#streetViewPanel [data-step]").forEach((btn) => {
    const offsets = { forward: 0, right: 90, back: 180, left: -90 };
    btn.addEventListener("click", () => stepStreetView(offsets[btn.dataset.step]));
  });

  $("svContextToggle").addEventListener("change", (e) => {
    toggleStreetViewContext(e.target.checked);
  });

  $("exitStreetViewBtn").addEventListener("click", () => exitStreetView());
}

// --- Help modal --------------------------------------------------------

function initHelpModal() {
  const modal = $("helpModal");
  const open = () => modal.classList.remove("hidden");
  const close = () => modal.classList.add("hidden");

  $("helpBtn").addEventListener("click", open);
  $("closeHelp").addEventListener("click", close);
  modal.addEventListener("click", (e) => {
    if (e.target === modal) close();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") close();
    if (e.key === "?") open();
  });
}

// --- Public entry point -------------------------------------------------

export function initUI() {
  initCompass();
  initCoordsHud();
  initPanelToggles();
  initSettings();
  initTopControls();
  initMeasureToolbar();
  initWalkButton();
  initStreetViewPanel();
  initHelpModal();

  document.addEventListener("app:modechange", (e) => updateModeUI(e.detail.mode));
  document.addEventListener("app:toast", (e) => showToast(e.detail.message));

  updateModeUI(state.mode);
}

export function hideLoadingOverlay() {
  $("loadingOverlay").classList.add("hidden");
}
