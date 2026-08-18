// ---------------------------------------------------------------------------
// bookmarks.js
// Curated jump-to lists for India and the world, plus a "My Pins" tab where
// visitors can save their own current view (persisted in localStorage).
// ---------------------------------------------------------------------------

import { state } from "./state.js";
import { CONFIG } from "./config.js";
import { flyTo } from "./camera.js";
import { enterStreetView } from "./streetview.js";

export const INDIA_PLACES = [
  { name: "Taj Mahal, Agra", lon: 78.0421, lat: 27.1751 },
  { name: "Red Fort, Delhi", lon: 77.241, lat: 28.6562 },
  { name: "India Gate, Delhi", lon: 77.2295, lat: 28.6129 },
  { name: "Gateway of India, Mumbai", lon: 72.8347, lat: 18.922 },
  { name: "Golden Temple, Amritsar", lon: 74.8765, lat: 31.62 },
  { name: "Hawa Mahal, Jaipur", lon: 75.8267, lat: 26.9239 },
  { name: "Mysore Palace", lon: 76.6552, lat: 12.3052 },
  { name: "Charminar, Hyderabad", lon: 78.4747, lat: 17.3616 },
  { name: "Qutub Minar, Delhi", lon: 77.1855, lat: 28.5245 },
  { name: "Victoria Memorial, Kolkata", lon: 88.3426, lat: 22.5448 },
  { name: "Meenakshi Temple, Madurai", lon: 78.1198, lat: 9.9195 },
  { name: "Konark Sun Temple", lon: 86.0945, lat: 19.8876 },
  { name: "Pangong Lake, Ladakh", lon: 78.462, lat: 33.7623, height: 5000 },
  { name: "Alleppey Backwaters, Kerala", lon: 76.3388, lat: 9.4981 },
  { name: "Marina Beach, Chennai", lon: 80.2824, lat: 13.05 },
  { name: "Varanasi Ghats", lon: 83.01, lat: 25.3109 },
];

export const WORLD_PLACES = [
  { name: "Eiffel Tower, Paris", lon: 2.2945, lat: 48.8584 },
  { name: "Statue of Liberty, New York", lon: -74.0445, lat: 40.6892 },
  { name: "Colosseum, Rome", lon: 12.4922, lat: 41.8902 },
  { name: "Great Wall (Badaling), China", lon: 116.0208, lat: 40.3592 },
  { name: "Sydney Opera House", lon: 151.2153, lat: -33.8568 },
  { name: "Burj Khalifa, Dubai", lon: 55.2744, lat: 25.1972, height: 900 },
  { name: "Big Ben, London", lon: -0.1246, lat: 51.5007 },
  { name: "Christ the Redeemer, Rio", lon: -43.2105, lat: -22.9519, height: 900 },
  { name: "Petra, Jordan", lon: 35.4444, lat: 30.3285 },
  { name: "Machu Picchu, Peru", lon: -72.545, lat: -13.1631, height: 1200 },
  { name: "Great Pyramid of Giza", lon: 31.1342, lat: 29.9792 },
  { name: "Times Square, New York", lon: -73.9855, lat: 40.758 },
  { name: "Golden Gate Bridge, San Francisco", lon: -122.4783, lat: 37.8199, height: 900 },
  { name: "Mount Fuji, Japan", lon: 138.7274, lat: 35.3606, height: 6000 },
  { name: "Santorini, Greece", lon: 25.4615, lat: 36.3932 },
  { name: "Niagara Falls", lon: -79.0849, lat: 43.0962, height: 700 },
];

function loadPins() {
  try {
    const raw = localStorage.getItem(CONFIG.PINS_STORAGE_KEY);
    state.pins = raw ? JSON.parse(raw) : [];
  } catch {
    state.pins = [];
  }
}

function savePins() {
  localStorage.setItem(CONFIG.PINS_STORAGE_KEY, JSON.stringify(state.pins));
}

async function goToPlace(place) {
  if (state.mode === "streetview") {
    await enterStreetView(place.lon, place.lat);
  } else {
    flyTo({
      lon: place.lon,
      lat: place.lat,
      height: place.height || 600,
      heading: place.heading ?? 25,
      pitch: place.pitch ?? -25,
      duration: 2.6,
    });
  }
}

function renderList(container, places) {
  container.innerHTML = "";
  for (const place of places) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "place-item";
    btn.textContent = place.name;
    btn.addEventListener("click", () => goToPlace(place));
    container.appendChild(btn);
  }
}

function renderPins() {
  const list = document.getElementById("pinsList");
  list.innerHTML = "";
  if (!state.pins.length) {
    const empty = document.createElement("li");
    empty.className = "pins-empty";
    empty.textContent = "No saved pins yet. Fly somewhere and tap “Save current view”.";
    list.appendChild(empty);
    return;
  }
  state.pins.forEach((pin, index) => {
    const li = document.createElement("li");
    li.className = "pin-item";

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "place-item";
    btn.textContent = pin.name;
    btn.addEventListener("click", () => goToPlace(pin));

    const del = document.createElement("button");
    del.type = "button";
    del.className = "pin-delete";
    del.setAttribute("aria-label", `Delete pin ${pin.name}`);
    del.textContent = "✕";
    del.addEventListener("click", () => {
      state.pins.splice(index, 1);
      savePins();
      renderPins();
    });

    li.appendChild(btn);
    li.appendChild(del);
    list.appendChild(li);
  });
}

function addCurrentViewAsPin() {
  const viewer = state.viewer;
  if (!viewer) return;
  const name = window.prompt("Name this pin:", "My Pin");
  if (!name) return;

  let lon, lat;
  if (state.mode === "streetview" && state.currentPanoLocation) {
    ({ lon, lat } = state.currentPanoLocation);
  } else {
    const center = viewer.camera.positionCartographic;
    lon = Cesium.Math.toDegrees(center.longitude);
    lat = Cesium.Math.toDegrees(center.latitude);
  }

  state.pins.push({ name, lon, lat, height: 600, pitch: -25 });
  savePins();
  renderPins();
}

export function initBookmarks() {
  loadPins();
  renderList(document.getElementById("tab-india"), INDIA_PLACES);
  renderList(document.getElementById("tab-world"), WORLD_PLACES);
  renderPins();

  document.getElementById("addPinBtn").addEventListener("click", addCurrentViewAsPin);

  const tabButtons = document.querySelectorAll(".tab-btn");
  tabButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      tabButtons.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      document.querySelectorAll(".tab-content").forEach((c) => c.classList.add("hidden"));
      document.getElementById(`tab-${btn.dataset.tab}`).classList.remove("hidden");
    });
  });
}
