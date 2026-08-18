// ---------------------------------------------------------------------------
// camera.js
// Small, reusable helpers around the Cesium camera and the screen space
// camera controller. Nothing in here is aware of "modes" beyond restoring
// sane controller defaults.
// ---------------------------------------------------------------------------

import { state } from "./state.js";

/**
 * Fly the camera to a longitude/latitude/height with an optional heading and
 * pitch. Angles are in degrees for convenience at the call site.
 */
export function flyTo({ lon, lat, height = 800, heading = 0, pitch = -30, duration = 2.4 }) {
  const viewer = state.viewer;
  if (!viewer) return;
  viewer.camera.flyTo({
    destination: Cesium.Cartesian3.fromDegrees(lon, lat, height),
    orientation: {
      heading: Cesium.Math.toRadians(heading),
      pitch: Cesium.Math.toRadians(pitch),
      roll: 0,
    },
    duration,
  });
}

/** Instantly set the view (no animation) — used for the very first load. */
export function setViewInstant({ lon, lat, height = 800, heading = 0, pitch = -30 }) {
  const viewer = state.viewer;
  if (!viewer) return;
  viewer.camera.setView({
    destination: Cesium.Cartesian3.fromDegrees(lon, lat, height),
    orientation: {
      heading: Cesium.Math.toRadians(heading),
      pitch: Cesium.Math.toRadians(pitch),
      roll: 0,
    },
  });
}

/** Smoothly rotate the camera back to true north, keeping position/pitch. */
export function resetNorth() {
  const viewer = state.viewer;
  if (!viewer) return;
  const camera = viewer.camera;
  viewer.camera.flyTo({
    destination: camera.position,
    orientation: {
      heading: 0,
      pitch: camera.pitch,
      roll: 0,
    },
    duration: 0.8,
  });
}

/** Current camera heading in degrees, 0-360, for the compass widget. */
export function getHeadingDegrees() {
  const viewer = state.viewer;
  if (!viewer) return 0;
  return Cesium.Math.toDegrees(viewer.camera.heading);
}

/**
 * Re-apply the screen space camera controller settings appropriate for the
 * current mode. Street View restricts translate/zoom; every other mode gets
 * full free-look navigation restored.
 */
export function syncCameraController() {
  const viewer = state.viewer;
  if (!viewer) return;
  const controller = viewer.scene.screenSpaceCameraController;
  controller.enableInputs = true;

  if (state.mode === "streetview") {
    controller.enableRotate = true;
    controller.enableTilt = true;
    controller.enableTranslate = false;
    controller.enableZoom = false;
    controller.enableLook = true;
  } else {
    controller.enableRotate = true;
    controller.enableTilt = true;
    controller.enableTranslate = true;
    controller.enableZoom = true;
    controller.enableLook = true;
  }
}

/** Fully disable default navigation — used while Walk Mode owns the camera. */
export function disableDefaultNavigation() {
  const viewer = state.viewer;
  if (!viewer) return;
  viewer.scene.screenSpaceCameraController.enableInputs = false;
}
