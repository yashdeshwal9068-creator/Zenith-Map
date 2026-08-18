// ---------------------------------------------------------------------------
// state.js
// A single shared object holding everything that changes at runtime. Every
// module imports `state` instead of passing a dozen arguments around or
// creating circular imports between feature modules.
// ---------------------------------------------------------------------------

export const state = {
  viewer: null,

  // "explore" | "photoreal" | "streetview"
  mode: "explore",
  previousMode: "explore",

  // Cesium primitives, created lazily and reused.
  osmBuildings: null,
  googleTileset: null,
  googleTilesetPromise: null,

  // Google Street View plumbing.
  streetViewProvider: null,
  streetViewProviderPromise: null,
  currentPanoramaPrimitive: null,
  currentPanoLocation: null, // { lon, lat }
  originalFov: null,

  // Walk mode.
  walkModeActive: false,

  // Measurement tool.
  measureMode: null, // null | "distance" | "area" | "height"
  measurePoints: [],
  measureEntities: [],
  _shapeEntity: null, // the in-progress polyline/polygon/height-line entity

  // Internal: the wheel handler used for Street View's FOV-based zoom.
  _wheelHandler: null,

  // Settings.
  units: "metric",

  // Saved pins (loaded from localStorage on boot).
  pins: [],
};
