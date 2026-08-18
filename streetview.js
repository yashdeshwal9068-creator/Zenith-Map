// ---------------------------------------------------------------------------
// streetview.js
// Loads real Google Street View panoramas into the CesiumJS scene
// (CesiumJS >= 1.139, via Cesium.GoogleStreetViewCubeMapPanoramaProvider) and
// manages the "Photorealistic 3D" Google Maps Platform tileset that can also
// be used as context underneath a panorama.
//
// Street View credentials are fetched through Cesium ion's experimental
// `/experimental/panoramas/google` endpoint so you do NOT need your own
// Google Maps API key. Cesium notes this endpoint is experimental / meant
// for development — see the README for production alternatives.
// ---------------------------------------------------------------------------

import { state } from "./state.js";
import { CONFIG } from "./config.js";
import { flyTo, syncCameraController } from "./camera.js";

function toast(message) {
  document.dispatchEvent(new CustomEvent("app:toast", { detail: { message } }));
}

function notifyModeChange() {
  document.dispatchEvent(new CustomEvent("app:modechange", { detail: { mode: state.mode } }));
}

/** Lazily create (once) the Google Photorealistic 3D Tiles tileset. */
export async function ensureGoogleTileset() {
  if (state.googleTileset) return state.googleTileset;
  if (state.googleTilesetPromise) return state.googleTilesetPromise;

  state.googleTilesetPromise = (async () => {
    // Note: Google's terms for Photorealistic 3D Tiles ask that any
    // geocoding shown alongside them also go through Google's geocoder.
    // This app uses OpenStreetMap Nominatim for search instead (see
    // search.js / README) — fine for personal/portfolio use, but switch
    // the search implementation to Cesium's Google geocoder if you need
    // strict compliance for a commercial deployment.
    const tileset = await Cesium.createGooglePhotorealistic3DTileset();
    state.viewer.scene.primitives.add(tileset);
    state.googleTileset = tileset;
    return tileset;
  })();

  return state.googleTilesetPromise;
}

/** Lazily create (once) the Street View panorama provider. */
async function ensureStreetViewProvider() {
  if (state.streetViewProvider) return state.streetViewProvider;
  if (state.streetViewProviderPromise) return state.streetViewProviderPromise;

  state.streetViewProviderPromise = (async () => {
    const ionResponse = await Cesium.Resource.fetchJson({
      url: `${Cesium.Ion.defaultServer}/experimental/panoramas/google`,
      headers: { Authorization: `Bearer ${Cesium.Ion.defaultAccessToken}` },
    });

    Cesium.GoogleMaps.defaultStreetViewStaticApiKey = ionResponse.options.key;
    Cesium.GoogleMaps.streetViewStaticApiEndpoint = ionResponse.options.url;

    const provider = await Cesium.GoogleStreetViewCubeMapPanoramaProvider.fromUrl();
    state.streetViewProvider = provider;
    return provider;
  })();

  return state.streetViewProviderPromise;
}

/** Try increasing search radii until a nearby panorama id is found. */
async function findNearestPano(provider, lon, lat) {
  for (const radius of CONFIG.STREETVIEW_SEARCH_RADII) {
    try {
      const cartographic = Cesium.Cartographic.fromDegrees(lon, lat, 0);
      const result = await provider.getNearestPanoId(cartographic, radius);
      if (result && result.panoId) return result;
    } catch (err) {
      // keep trying with a wider radius
    }
  }
  return null;
}

function setupWheelZoomHandlerOnce() {
  if (state._wheelHandler) return;
  const viewer = state.viewer;
  const handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
  const minFov = Cesium.Math.toRadians(CONFIG.STREETVIEW_MIN_FOV_DEG);
  const maxFov = Cesium.Math.toRadians(CONFIG.STREETVIEW_MAX_FOV_DEG);

  handler.setInputAction((wheelDelta) => {
    if (state.mode !== "streetview") return; // default zoom handles other modes
    const frustum = viewer.camera.frustum;
    let fov = frustum.fov;
    if (wheelDelta < 0) {
      fov *= 1.0 + CONFIG.STREETVIEW_ZOOM_SPEED;
    } else {
      fov *= 1.0 - CONFIG.STREETVIEW_ZOOM_SPEED;
    }
    frustum.fov = Cesium.Math.clamp(fov, minFov, maxFov);
  }, Cesium.ScreenSpaceEventType.WHEEL);

  state._wheelHandler = handler;
}

function removeCurrentPanorama() {
  if (state.currentPanoramaPrimitive) {
    state.viewer.scene.primitives.remove(state.currentPanoramaPrimitive);
    state.currentPanoramaPrimitive = null;
  }
}

/**
 * Enter Street View at a given longitude/latitude. Finds the nearest real
 * panorama, loads it as a scene primitive, and restricts camera controls to
 * rotate/tilt (matching the familiar Street View feel).
 */
export async function enterStreetView(lon, lat) {
  const viewer = state.viewer;
  if (!viewer) return;

  const enteringFresh = state.mode !== "streetview";
  if (enteringFresh) {
    state.previousMode = state.mode;
  }

  setupWheelZoomHandlerOnce();

  let provider;
  try {
    provider = await ensureStreetViewProvider();
  } catch (err) {
    toast("Could not reach the Street View service. Check your Cesium ion token in js/config.js.");
    console.error(err);
    return;
  }

  const panoIdObject = await findNearestPano(provider, lon, lat);
  if (!panoIdObject) {
    toast("No Street View coverage found near that spot. Try a location on a named road, or a major city.");
    return;
  }

  let streetViewPanorama;
  try {
    const panoCartographic = Cesium.Cartographic.fromDegrees(
      panoIdObject.longitude ?? lon,
      panoIdObject.latitude ?? lat,
      0
    );
    streetViewPanorama = await provider.loadPanorama({
      cartographic: panoCartographic,
      panoId: panoIdObject.panoId,
    });
  } catch (err) {
    toast("That panorama failed to load. Try another spot nearby.");
    console.error(err);
    return;
  }

  removeCurrentPanorama();
  viewer.scene.primitives.add(streetViewPanorama);
  state.currentPanoramaPrimitive = streetViewPanorama;

  const finalLon = panoIdObject.longitude ?? lon;
  const finalLat = panoIdObject.latitude ?? lat;
  state.currentPanoLocation = { lon: finalLon, lat: finalLat };

  viewer.scene.globe.show = false;
  if (state.osmBuildings) state.osmBuildings.show = false;

  // Hide the Photorealistic 3D Tiles context layer on a fresh entry so it
  // starts off matching the (unchecked) "Show 3D context" checkbox. Steps
  // between nearby panoramas leave the user's toggle choice alone.
  if (enteringFresh) {
    if (state.googleTileset) state.googleTileset.show = false;
    const contextCheckbox = document.getElementById("svContextToggle");
    if (contextCheckbox) contextCheckbox.checked = false;
  }

  if (state.originalFov === null) {
    state.originalFov = viewer.camera.frustum.fov;
  }

  const lookPosition = Cesium.Cartesian3.fromDegrees(finalLon, finalLat, 0);
  viewer.camera.lookAt(
    lookPosition,
    new Cesium.HeadingPitchRange(Cesium.Math.toRadians(-90), 0, 2)
  );
  viewer.camera.lookAtTransform(Cesium.Matrix4.IDENTITY);

  state.mode = "streetview";
  syncCameraController();
  notifyModeChange();
}

/** Toggle the Photorealistic 3D Tiles as spatial context under a panorama. */
export async function toggleStreetViewContext(show) {
  const tileset = await ensureGoogleTileset();
  tileset.show = show;
}

/** Step a short distance in a direction relative to the current camera heading. */
export async function stepStreetView(directionDegOffset) {
  if (!state.currentPanoLocation) return;
  const viewer = state.viewer;
  const headingRad = viewer.camera.heading + Cesium.Math.toRadians(directionDegOffset);
  const { lon, lat } = state.currentPanoLocation;
  const dest = destinationPoint(lon, lat, headingRad, CONFIG.STREETVIEW_STEP_METERS);
  await enterStreetView(dest.lon, dest.lat);
}

/** Standard spherical "destination point given bearing and distance" formula. */
function destinationPoint(lon, lat, bearingRad, distanceMeters) {
  const R = 6378137; // WGS84 mean radius, meters
  const lat1 = Cesium.Math.toRadians(lat);
  const lon1 = Cesium.Math.toRadians(lon);
  const angularDist = distanceMeters / R;

  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(angularDist) +
      Math.cos(lat1) * Math.sin(angularDist) * Math.cos(bearingRad)
  );
  const lon2 =
    lon1 +
    Math.atan2(
      Math.sin(bearingRad) * Math.sin(angularDist) * Math.cos(lat1),
      Math.cos(angularDist) - Math.sin(lat1) * Math.sin(lat2)
    );

  return { lon: Cesium.Math.toDegrees(lon2), lat: Cesium.Math.toDegrees(lat2) };
}

/** Leave Street View and return to explore/photoreal mode. */
export async function exitStreetView(targetMode) {
  const viewer = state.viewer;
  if (!viewer) return;

  removeCurrentPanorama();
  viewer.camera.lookAtTransform(Cesium.Matrix4.IDENTITY);
  if (state.originalFov !== null) {
    viewer.camera.frustum.fov = state.originalFov;
  }

  const nextMode = targetMode || state.previousMode || "explore";
  const lastLocation = state.currentPanoLocation;
  state.currentPanoLocation = null;

  if (nextMode === "explore") {
    viewer.scene.globe.show = true;
    if (state.osmBuildings) state.osmBuildings.show = true;
    if (state.googleTileset) state.googleTileset.show = false;
  } else {
    viewer.scene.globe.show = false;
    if (state.osmBuildings) state.osmBuildings.show = false;
    const tileset = await ensureGoogleTileset();
    tileset.show = true;
  }

  state.mode = nextMode;
  syncCameraController();
  notifyModeChange();

  if (lastLocation) {
    flyTo({ lon: lastLocation.lon, lat: lastLocation.lat, height: 450, pitch: -30, duration: 1.6 });
  }
}
