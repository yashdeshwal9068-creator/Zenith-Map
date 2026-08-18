// ---------------------------------------------------------------------------
// measure.js
// Click-to-measure tool: straight-line distance (multi-point), ground area
// (polygon), and point-to-point height difference. Works against whatever is
// currently visible under the cursor — terrain, OSM buildings, or the Google
// Photorealistic 3D Tiles — via Scene#pickPosition. Not available in Street
// View mode, since a panorama has no measurable geometry of its own unless
// the "Show 3D context" tileset is also switched on.
// ---------------------------------------------------------------------------

import { state } from "./state.js";

const LINE_COLOR = "#3FA796";
const AREA_COLOR = "#3FA796";
const HEIGHT_COLOR = "#E2A33B";

let handler = null;

function toast(message) {
  document.dispatchEvent(new CustomEvent("app:toast", { detail: { message } }));
}

function broadcastResult(text) {
  document.dispatchEvent(new CustomEvent("app:measure", { detail: { text } }));
}

export function formatDistance(meters) {
  if (state.units === "imperial") {
    const feet = meters * 3.28084;
    return feet >= 5280 ? `${(feet / 5280).toFixed(2)} mi` : `${feet.toFixed(1)} ft`;
  }
  return meters >= 1000 ? `${(meters / 1000).toFixed(2)} km` : `${meters.toFixed(1)} m`;
}

export function formatArea(sqMeters) {
  if (state.units === "imperial") {
    const acres = sqMeters * 0.000247105;
    return acres >= 640 ? `${(acres / 640).toFixed(2)} sq mi` : `${acres.toFixed(2)} ac`;
  }
  return sqMeters >= 1e6 ? `${(sqMeters / 1e6).toFixed(3)} km²` : `${sqMeters.toFixed(1)} m²`;
}

function totalDistance(points) {
  let d = 0;
  for (let i = 1; i < points.length; i++) {
    d += Cesium.Cartesian3.distance(points[i - 1], points[i]);
  }
  return d;
}

function computePolygonArea(cartesians) {
  if (cartesians.length < 3) return 0;
  const tangentPlane = Cesium.EllipsoidTangentPlane.fromPoints(cartesians, Cesium.Ellipsoid.WGS84);
  const positions2D = tangentPlane.projectPointsOntoPlane(cartesians);
  let area = 0;
  for (let i = 0; i < positions2D.length; i++) {
    const j = (i + 1) % positions2D.length;
    area += positions2D[i].x * positions2D[j].y;
    area -= positions2D[j].x * positions2D[i].y;
  }
  return Math.abs(area) / 2;
}

function addMarker(cartesian, color) {
  const marker = state.viewer.entities.add({
    position: cartesian,
    point: {
      pixelSize: 8,
      color: Cesium.Color.fromCssColorString(color),
      outlineColor: Cesium.Color.WHITE,
      outlineWidth: 1,
      disableDepthTestDistance: Number.POSITIVE_INFINITY,
    },
  });
  state.measureEntities.push(marker);
}

function removeShapeEntity() {
  if (state._shapeEntity) {
    state.viewer.entities.remove(state._shapeEntity);
    state.measureEntities = state.measureEntities.filter((e) => e !== state._shapeEntity);
    state._shapeEntity = null;
  }
}

function makeLabel(text, color) {
  return {
    text,
    font: '600 13px "JetBrains Mono", monospace',
    fillColor: Cesium.Color.WHITE,
    showBackground: true,
    backgroundColor: Cesium.Color.fromCssColorString("#0B1210").withAlpha(0.85),
    backgroundPadding: new Cesium.Cartesian2(8, 5),
    outlineColor: Cesium.Color.fromCssColorString(color),
    outlineWidth: 1,
    style: Cesium.LabelStyle.FILL,
    pixelOffset: new Cesium.Cartesian2(0, -20),
    disableDepthTestDistance: Number.POSITIVE_INFINITY,
  };
}

function redrawDistance() {
  removeShapeEntity();
  if (state.measurePoints.length < 2) return;
  const total = totalDistance(state.measurePoints);
  const text = formatDistance(total);
  const entity = state.viewer.entities.add({
    polyline: {
      positions: [...state.measurePoints],
      width: 3,
      material: Cesium.Color.fromCssColorString(LINE_COLOR),
    },
    position: state.measurePoints[state.measurePoints.length - 1],
    label: makeLabel(text, LINE_COLOR),
  });
  state._shapeEntity = entity;
  state.measureEntities.push(entity);
  broadcastResult(`Distance: ${text} (${state.measurePoints.length} points)`);
}

function redrawArea() {
  removeShapeEntity();
  if (state.measurePoints.length < 3) {
    broadcastResult(`Area: click ${3 - state.measurePoints.length} more point(s)`);
    return;
  }
  const area = computePolygonArea(state.measurePoints);
  const text = formatArea(area);
  const entity = state.viewer.entities.add({
    polygon: {
      hierarchy: [...state.measurePoints],
      material: Cesium.Color.fromCssColorString(AREA_COLOR).withAlpha(0.32),
      outline: true,
      outlineColor: Cesium.Color.fromCssColorString(AREA_COLOR),
      perPositionHeight: true,
    },
    position: state.measurePoints[state.measurePoints.length - 1],
    label: makeLabel(text, AREA_COLOR),
  });
  state._shapeEntity = entity;
  state.measureEntities.push(entity);
  broadcastResult(`Area: ${text} (${state.measurePoints.length} points)`);
}

function addHeightPoint(cartesian) {
  if (state.measurePoints.length >= 2) {
    clearMeasurements(true); // wipe old pair but keep height mode active
  }
  state.measurePoints.push(cartesian);
  addMarker(cartesian, HEIGHT_COLOR);

  if (state.measurePoints.length === 2) {
    const [p1, p2] = state.measurePoints;
    const c1 = Cesium.Cartographic.fromCartesian(p1);
    const c2 = Cesium.Cartographic.fromCartesian(p2);
    const vertical = Math.abs(c1.height - c2.height);
    const geodesic = new Cesium.EllipsoidGeodesic(c1, c2);
    const horizontal = geodesic.surfaceDistance;
    const direct = Cesium.Cartesian3.distance(p1, p2);

    const text = `↕ ${formatDistance(vertical)}  →  ${formatDistance(horizontal)}`;
    const entity = state.viewer.entities.add({
      polyline: {
        positions: [p1, p2],
        width: 3,
        material: new Cesium.PolylineDashMaterialProperty({
          color: Cesium.Color.fromCssColorString(HEIGHT_COLOR),
        }),
      },
      position: p2,
      label: makeLabel(text, HEIGHT_COLOR),
    });
    state._shapeEntity = entity;
    state.measureEntities.push(entity);
    broadcastResult(
      `Height diff: ${formatDistance(vertical)} · Horizontal: ${formatDistance(horizontal)} · Direct: ${formatDistance(direct)}`
    );
  } else {
    broadcastResult("Height: click a second point");
  }
}

function onLeftClick(movement) {
  if (!state.measureMode) return;
  const viewer = state.viewer;
  if (!viewer.scene.pickPositionSupported) {
    toast("This browser/GPU can't do precise 3D picking, so measuring is unavailable.");
    return;
  }
  const cartesian = viewer.scene.pickPosition(movement.position);
  if (!Cesium.defined(cartesian)) return;

  if (state.measureMode === "distance") {
    state.measurePoints.push(cartesian);
    addMarker(cartesian, LINE_COLOR);
    redrawDistance();
  } else if (state.measureMode === "area") {
    state.measurePoints.push(cartesian);
    addMarker(cartesian, AREA_COLOR);
    redrawArea();
  } else if (state.measureMode === "height") {
    addHeightPoint(cartesian);
  }
}

export function initMeasureHandler() {
  if (handler) return;
  handler = new Cesium.ScreenSpaceEventHandler(state.viewer.scene.canvas);
  handler.setInputAction(onLeftClick, Cesium.ScreenSpaceEventType.LEFT_CLICK);
}

export function setMeasureMode(mode) {
  removeShapeEntity();
  for (const e of state.measureEntities) {
    state.viewer.entities.remove(e);
  }
  state.measureEntities = [];
  state.measurePoints = [];

  state.measureMode = mode;
  state.viewer.scene.canvas.style.cursor = mode ? "crosshair" : "default";
  if (mode === "distance") broadcastResult("Distance: click at least 2 points");
  else if (mode === "area") broadcastResult("Area: click at least 3 points");
  else if (mode === "height") broadcastResult("Height: click a first point");
  else broadcastResult("");
}

/** Clears drawn shapes/points. Pass keepMode=false (default) to also stop measuring. */
export function clearMeasurements(keepMode = false) {
  removeShapeEntity();
  for (const e of state.measureEntities) {
    state.viewer.entities.remove(e);
  }
  state.measureEntities = [];
  state.measurePoints = [];
  if (!keepMode) {
    state.measureMode = null;
    state.viewer.scene.canvas.style.cursor = "default";
    broadcastResult("");
  }
}
