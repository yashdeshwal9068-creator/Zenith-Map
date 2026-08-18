// ---------------------------------------------------------------------------
// config.js
// All the values you are likely to want to tweak live here.
// ---------------------------------------------------------------------------

export const CONFIG = {
  // Get a free token at https://ion.cesium.com/tokens (see README for steps).
  CESIUM_ION_TOKEN:
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJqdGkiOiIzNjQxMjZmNy04Nzc5LTRhNDgtODY1Yi1jNTlkZThlZjI4MmIiLCJpZCI6NDY3NDYxLCJpc3MiOiJodHRwczovL2FwaS5jZXNpdW0uY29tIiwiYXVkIjoidW5kZWZpbmVkX2RlZmF1bHQiLCJpYXQiOjE3ODY1OTg3MjV9.mxT41hi0BkcfrFB0UAuOuwx71EHq6UsmWZzG-aQ5UEk",

  // Initial camera view when the site loads (centered on India).
  START_VIEW: {
    lon: 78.9629,
    lat: 22.5937,
    height: 3200000,
    heading: 0,
    pitch: -60,
    duration: 0, // instant on first load
  },

  // Default measurement unit system: "metric" or "imperial".
  UNITS_DEFAULT: "metric",

  // First-person "Walk Mode" tuning.
  WALK_SPEED: 45, // meters/second at normal speed
  WALK_RUN_MULTIPLIER: 3.2, // multiplier while holding Shift
  WALK_LOOK_SENSITIVITY: 0.0025, // radians per pixel of mouse movement

  // Street View: search radii (meters) tried in order when looking for the
  // nearest available panorama to a clicked/searched point.
  STREETVIEW_SEARCH_RADII: [75, 200, 600, 1500, 4000],

  // Distance (meters) moved per tap of the Street View step arrows.
  STREETVIEW_STEP_METERS: 18,

  // Field of view limits used for the Street-View-style scroll zoom.
  STREETVIEW_MIN_FOV_DEG: 20,
  STREETVIEW_MAX_FOV_DEG: 100,
  STREETVIEW_ZOOM_SPEED: 0.06,

  // localStorage key used to persist the user's saved pins.
  PINS_STORAGE_KEY: "iw3d_saved_pins_v1",
};
