// ---------------------------------------------------------------------------
// controls.js
// A free-flying first-person control scheme: click to lock the mouse, WASD
// (or arrow keys) to move, mouse to look, Space/C for up/down, Shift to run,
// Esc to release. Only usable in Explore / Photorealistic modes — Street
// View has its own rotate-and-step interaction model.
// ---------------------------------------------------------------------------

import { state } from "./state.js";
import { CONFIG } from "./config.js";
import { disableDefaultNavigation, syncCameraController } from "./camera.js";

const pressedKeys = new Set();
let rafId = null;
let lastTime = null;
let canvasRef = null;

function onKeyDown(e) {
  pressedKeys.add(e.code);
}
function onKeyUp(e) {
  pressedKeys.delete(e.code);
}

function onMouseMove(e) {
  if (document.pointerLockElement !== canvasRef) return;
  const camera = state.viewer.camera;
  camera.lookRight(e.movementX * CONFIG.WALK_LOOK_SENSITIVITY);
  camera.lookUp(-e.movementY * CONFIG.WALK_LOOK_SENSITIVITY);
}

function tick(time) {
  if (!state.walkModeActive) return;
  if (lastTime === null) lastTime = time;
  const dt = Math.min((time - lastTime) / 1000, 0.1); // clamp huge tab-switch gaps
  lastTime = time;

  const camera = state.viewer.camera;
  const running = pressedKeys.has("ShiftLeft") || pressedKeys.has("ShiftRight");
  const speed = CONFIG.WALK_SPEED * (running ? CONFIG.WALK_RUN_MULTIPLIER : 1) * dt;

  if (pressedKeys.has("KeyW") || pressedKeys.has("ArrowUp")) camera.moveForward(speed);
  if (pressedKeys.has("KeyS") || pressedKeys.has("ArrowDown")) camera.moveBackward(speed);
  if (pressedKeys.has("KeyA") || pressedKeys.has("ArrowLeft")) camera.moveLeft(speed);
  if (pressedKeys.has("KeyD") || pressedKeys.has("ArrowRight")) camera.moveRight(speed);
  if (pressedKeys.has("Space")) camera.moveUp(speed);
  if (pressedKeys.has("KeyC")) camera.moveDown(speed);

  rafId = requestAnimationFrame(tick);
}

function onPointerLockChange() {
  if (document.pointerLockElement !== canvasRef && state.walkModeActive) {
    // User pressed Esc (browser releases the lock natively) — mirror that in our state.
    deactivateWalkMode();
    document.dispatchEvent(new CustomEvent("app:walkmodechange", { detail: { active: false } }));
  }
}

function activateWalkMode() {
  if (state.mode === "streetview") {
    document.dispatchEvent(
      new CustomEvent("app:toast", { detail: { message: "Exit Street View to use Walk Mode." } })
    );
    return;
  }
  state.walkModeActive = true;
  disableDefaultNavigation();
  canvasRef.requestPointerLock();
  pressedKeys.clear();
  lastTime = null;
  rafId = requestAnimationFrame(tick);
}

function deactivateWalkMode() {
  state.walkModeActive = false;
  pressedKeys.clear();
  if (rafId) cancelAnimationFrame(rafId);
  rafId = null;
  if (document.pointerLockElement === canvasRef) {
    document.exitPointerLock();
  }
  syncCameraController();
}

export function toggleWalkMode() {
  if (state.walkModeActive) {
    deactivateWalkMode();
  } else {
    activateWalkMode();
  }
  document.dispatchEvent(
    new CustomEvent("app:walkmodechange", { detail: { active: state.walkModeActive } })
  );
}

export function initWalkControls() {
  canvasRef = state.viewer.scene.canvas;
  document.addEventListener("keydown", onKeyDown);
  document.addEventListener("keyup", onKeyUp);
  document.addEventListener("mousemove", onMouseMove);
  document.addEventListener("pointerlockchange", onPointerLockChange);
}
