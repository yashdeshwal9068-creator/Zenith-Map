// ---------------------------------------------------------------------------
// search.js
// Type any place on Earth and fly there (or drop straight into Street View
// if that mode is active). Uses OpenStreetMap's free Nominatim geocoder, so
// no API key is required. Nominatim's usage policy asks for light, non-bulk
// client use — fine for a personal/portfolio site; swap in a paid geocoder
// if you expect heavy traffic (see README).
// ---------------------------------------------------------------------------

import { state } from "./state.js";
import { flyTo } from "./camera.js";
import { enterStreetView } from "./streetview.js";

const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";
let debounceTimer = null;

async function geocode(query) {
  const url = `${NOMINATIM_URL}?format=jsonv2&limit=6&addressdetails=0&q=${encodeURIComponent(query)}`;
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`Geocoding failed (${res.status})`);
  const data = await res.json();
  return data.map((item) => ({
    label: item.display_name,
    lon: parseFloat(item.lon),
    lat: parseFloat(item.lat),
    boundingbox: item.boundingbox ? item.boundingbox.map(Number) : null,
  }));
}

function heightFromBoundingBox(bbox) {
  if (!bbox) return 900;
  const [south, north, west, east] = bbox;
  const latSpanM = Math.abs(north - south) * 111320;
  const lonSpanM = Math.abs(east - west) * 111320 * Math.cos(Cesium.Math.toRadians((north + south) / 2));
  const diagonal = Math.sqrt(latSpanM * latSpanM + lonSpanM * lonSpanM);
  return Cesium.Math.clamp(diagonal * 1.3, 350, 400000);
}

async function goToResult(result) {
  if (state.mode === "streetview") {
    await enterStreetView(result.lon, result.lat);
  } else {
    flyTo({
      lon: result.lon,
      lat: result.lat,
      height: heightFromBoundingBox(result.boundingbox),
      pitch: -35,
      duration: 2.6,
    });
  }
}

export function initSearchUI() {
  const form = document.getElementById("searchForm");
  const input = document.getElementById("searchInput");
  const resultsBox = document.getElementById("searchResults");

  function hideResults() {
    resultsBox.classList.add("hidden");
    resultsBox.innerHTML = "";
  }

  function renderResults(results) {
    if (!results.length) {
      resultsBox.innerHTML = `<div class="search-empty">No matches. Try a different spelling.</div>`;
      resultsBox.classList.remove("hidden");
      return;
    }
    resultsBox.innerHTML = "";
    for (const r of results) {
      const item = document.createElement("button");
      item.type = "button";
      item.className = "search-result-item";
      item.textContent = r.label;
      item.addEventListener("click", () => {
        hideResults();
        input.value = r.label;
        goToResult(r);
      });
      resultsBox.appendChild(item);
    }
    resultsBox.classList.remove("hidden");
  }

  input.addEventListener("input", () => {
    const query = input.value.trim();
    clearTimeout(debounceTimer);
    if (query.length < 3) {
      hideResults();
      return;
    }
    debounceTimer = setTimeout(async () => {
      try {
        const results = await geocode(query);
        renderResults(results);
      } catch (err) {
        console.error(err);
      }
    }, 400);
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const query = input.value.trim();
    if (!query) return;
    try {
      const results = await geocode(query);
      if (results.length) {
        hideResults();
        await goToResult(results[0]);
      } else {
        renderResults([]);
      }
    } catch (err) {
      document.dispatchEvent(
        new CustomEvent("app:toast", { detail: { message: "Search failed. Check your connection." } })
      );
      console.error(err);
    }
  });

  document.addEventListener("click", (e) => {
    if (!resultsBox.contains(e.target) && e.target !== input) hideResults();
  });
}
