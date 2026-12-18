import { DESTINATIONS, PLACES } from "./data/catalog.js";
import {
  BUDGET_OPTIONS,
  DISTANCE_OPTIONS,
  INTEREST_OPTIONS,
  SCORE_WEIGHTS,
  TIME_OPTIONS,
  computePlaceScore,
  filterAndRankPlaces,
  formatDistance,
  haversineKm,
} from "./scoring.js";
import { attachSmartImgFallback, getCachedPhoto } from "./photoResolver.js";
import { renderPlacesMap } from "./components/mapView.js";
import {
  REUNION_APPS,
  fetchAllGroups,
  getOrCreateUserProfile,
  renderReunionHub,
} from "./components/reunionHub.js";

const SAVED_KEY = "yatrasethu_saved_v1";
const ROUTE_KEY = "yatrasethu_route_v1";

function loadJson(key, fallback) {
  try {
    const v = JSON.parse(localStorage.getItem(key) || "null");
    return v ?? fallback;
  } catch {
    return fallback;
  }
}

const state = {
  route: normalizePath(window.location.pathname),
  fromText: "Vijayawada city centre",
  selectedDestination: DESTINATIONS[0],
  interests: [],
  budget: "budget-high",
  time: "multi",
  maxDistanceKm: 200,
  discoveryMode: "mix", // 'famous' | 'gems' | 'mix'
  onlyNewFilter: false,
  savedIds: loadJson(SAVED_KEY, []),
  routeIds: loadJson(ROUTE_KEY, []),
  modalPlaceId: null,
  reunionGroups: [],
  activeReunionCode: "YT-4821",
  reunionAppMode: "FindMe Cloud",
  showReunionOnDiscoverMap: true,
  reunionClickMode: "my-location",
  targetMateId: null,
  toastMsg: null,
};

function normalizePath(path) {
  if (["/discover", "/map", "/reunion", "/saved", "/about"].includes(path)) return path;
  return "/";
}

function navigate(path) {
  state.route = normalizePath(path);
  window.history.pushState({}, "", state.route);
  render();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

window.addEventListener("popstate", () => {
  state.route = normalizePath(window.location.pathname);
  render();
});

function showToast(msg) {
  state.toastMsg = msg;
  renderToast();
  clearTimeout(window.__ysToastTimer);
  window.__ysToastTimer = setTimeout(() => {
    state.toastMsg = null;
    renderToast();
  }, 2800);
}

function renderToast() {
  let el = document.getElementById("ys-toast");
  if (!state.toastMsg) {
    if (el) el.remove();
    return;
  }
  if (!el) {
    el = document.createElement("div");
    el.id = "ys-toast";
    el.className = "toast";
    document.body.appendChild(el);
  }
  el.textContent = state.toastMsg;
}

function toggleSave(placeId) {
  if (state.savedIds.includes(placeId)) {
    state.savedIds = state.savedIds.filter((id) => id !== placeId);
    showToast("Removed from Saved places");
  } else {
    state.savedIds = [...state.savedIds, placeId];
    showToast("Saved place to your collection");
  }
  localStorage.setItem(SAVED_KEY, JSON.stringify(state.savedIds));
  render();
}

function toggleRouteStop(placeId) {
  if (state.routeIds.includes(placeId)) {
    state.routeIds = state.routeIds.filter((id) => id !== placeId);
    showToast("Removed stop from route");
  } else {
    state.routeIds = [...state.routeIds, placeId];
    showToast("Added stop to your Hidden-Gem Route");
  }
  localStorage.setItem(ROUTE_KEY, JSON.stringify(state.routeIds));
  render();
}

function renderNavbar() {
  const navItems = [
    { path: "/discover", label: "Discover" },
    { path: "/map", label: "Map" },
    { path: "/reunion", label: "Reunion" },
    { path: "/saved", label: "Saved" },
    { path: "/about", label: "About" },
  ];

  return `
    <header class="navbar">
      <div class="container navbar-inner">
        <a href="/" class="brand" data-nav="/">
          <svg width="36" height="36" viewBox="0 0 36 36" fill="none" aria-hidden="true">
            <rect width="36" height="36" rx="11" fill="#1B4332"/>
            <path d="M8 25C12 19 16 14 18 11C20 14 24 19 28 25H8Z" fill="#2D8A5E"/>
            <circle cx="24" cy="11" r="3.5" fill="#C9971F"/>
            <path d="M6 27H30" stroke="#FAF8F2" stroke-width="2" stroke-linecap="round"/>
          </svg>
          <div>
            <span class="brand-title">YatraSethu</span>
            <span class="brand-sub">Smart Travel · Safer Trails</span>
          </div>
        </a>

        <nav class="nav-links">
          ${navItems
            .map(
              (item) => `
            <button class="nav-link ${state.route === item.path ? "active" : ""}" data-nav="${item.path}">
              ${item.label}
            </button>
          `
            )
            .join("")}
        </nav>

        <div class="nav-actions">
          <button class="pill-btn reunion-pill" data-nav="/reunion">
            👥 Reunion <span class="count-badge" style="background:#C9971F;">5</span>
          </button>
          <button class="pill-btn" data-nav="/saved">
            🤍 Saved <span class="count-badge">${state.savedIds.length}</span>
          </button>
          <button class="pill-btn primary" data-nav="/discover">💎 Discover</button>
        </div>
      </div>
    </header>
  `;
}

function renderHome() {
  const hubs = DESTINATIONS.filter((d) => d.type === "City Hub");
  const districts = DESTINATIONS.filter((d) => d.type === "District");
  const heroPhoto =
    PLACES.find((p) => p.name.includes("Araku") || p.name.includes("Papi Hills"))?.photoUrl ||
    PLACES[0]?.photoUrl;

  return `
    <div class="container">
      <section class="hero-card">
        <img class="hero-bg" src="${heroPhoto}" alt="Scenic valley sunrise in Andhra Pradesh" />
        <div class="hero-overlay">
          <div class="hero-badge">💎 Discover beyond the tourist map · Now with Live Group Reunion</div>
          <h1 class="hero-title">Discover the places tourists miss.</h1>
          <p class="hero-sub">
            Explore <strong>${PLACES.length} real-photo places</strong> across all <strong>28 hubs &amp; Andhra Pradesh districts</strong> (5 brand-new gems added per district) with transparent Hidden Gem scoring and live group reunion tracking.
          </p>
          <div class="hero-ctas">
            <button class="cta-btn light" data-nav="/discover">💎 Discover Hidden Gems</button>
            <button class="cta-btn gold" data-nav="/reunion">👥 Open Group Reunion Hub</button>
            <button class="cta-btn outline-light" data-nav="/map">🗺️ Explore Map</button>
          </div>
        </div>
      </section>

      <!-- Preference Builder -->
      <section class="surface-card">
        <h2 class="section-heading">Where to where?</h2>
        <p class="section-sub">Pick any of the 5 city hubs or 23 Andhra Pradesh districts, customize your preferences, and uncover curated spots with real photographs.</p>

        <div class="route-inputs">
          <div class="field-group">
            <label for="from-input">From</label>
            <input id="from-input" class="input-box" value="${escapeHtml(state.fromText)}" placeholder="Starting point" />
          </div>
          <div class="field-group">
            <label for="to-select">To (28 Hubs &amp; Districts)</label>
            <select id="to-select" class="select-box">
              ${DESTINATIONS.map(
                (d) => `<option value="${d.id}" ${d.id === state.selectedDestination.id ? "selected" : ""}>${d.name} (${d.type})</option>`
              ).join("")}
            </select>
          </div>
          <button class="pill-btn primary" style="height:44px;padding:0 22px;" id="btn-go-discover">💎 Discover Hidden Gems</button>
        </div>

        <div style="font-size:0.78rem;font-weight:700;color:var(--muted);text-transform:uppercase;margin-bottom:8px;">5 City Hubs</div>
        <div class="chip-grid" style="margin-bottom:14px;">
          ${hubs
            .map(
              (d) => `
            <button class="chip hub-chip ${state.selectedDestination.id === d.id ? "active" : ""}" data-dest-id="${d.id}">
              ${d.name}
            </button>
          `
            )
            .join("")}
        </div>

        <div style="font-size:0.78rem;font-weight:700;color:var(--muted);text-transform:uppercase;margin-bottom:8px;">All 23 Andhra Pradesh Districts (+5 places added in each)</div>
        <div class="chip-grid">
          ${districts
            .map(
              (d) => `
            <button class="chip ${state.selectedDestination.id === d.id ? "active" : ""}" data-dest-id="${d.id}">
              ${d.name}
            </button>
          `
            )
            .join("")}
        </div>

        <hr style="border:none;border-top:1px solid var(--border);margin:18px 0;" />

        <div style="font-size:0.84rem;font-weight:700;margin-bottom:8px;">What do you love?</div>
        <div class="chip-grid">
          ${INTEREST_OPTIONS.map(
            (int) => `
            <button class="chip ${state.interests.includes(int) ? "active" : ""}" data-interest="${int}">
              ${int}
            </button>
          `
          ).join("")}
        </div>

        <div class="pref-row">
          <div>
            <div style="font-size:0.84rem;font-weight:700;margin-bottom:8px;">Budget</div>
            <div class="chip-grid">
              ${BUDGET_OPTIONS.map(
                (b) => `
                <button class="chip ${state.budget === b.id ? "active" : ""}" data-budget="${b.id}">${b.label}</button>
              `
              ).join("")}
            </div>
          </div>
          <div>
            <div style="font-size:0.84rem;font-weight:700;margin-bottom:8px;">Available time</div>
            <div class="chip-grid">
              ${TIME_OPTIONS.map(
                (t) => `
                <button class="chip ${state.time === t.id ? "active" : ""}" data-time="${t.id}">${t.label}</button>
              `
              ).join("")}
            </div>
          </div>
          <div>
            <div style="font-size:0.84rem;font-weight:700;margin-bottom:8px;">Maximum distance</div>
            <div class="chip-grid">
              ${DISTANCE_OPTIONS.map(
                (dist) => `
                <button class="chip ${state.maxDistanceKm === dist.km ? "active" : ""}" data-maxdist="${dist.km}">${dist.label}</button>
              `
              ).join("")}
            </div>
          </div>
        </div>
      </section>

      <!-- Group Location and Reunion Applications Feature Section -->
      <section class="surface-card" style="border-color:#D2B877;background:linear-gradient(180deg, #FFFFFF 0%, #FDFBF5 100%);">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:14px;flex-wrap:wrap;margin-bottom:16px;">
          <div>
            <span class="badge badge-new" style="margin-bottom:8px;">New Important Feature</span>
            <h2 class="section-heading">Group Location and Reunion Applications</h2>
            <p class="section-sub" style="margin-bottom:0;">Keep friends and family together across trails, temples, and road trips with five integrated reunion modes.</p>
          </div>
          <button class="pill-btn primary" data-nav="/reunion">Launch Reunion Hub →</button>
        </div>

        <div class="reunion-apps-grid" style="margin-bottom:0;">
          ${REUNION_APPS.map(
            (app) => `
            <button class="app-mode-card" data-open-reunion-app="${app.id}">
              <span style="font-size:1.35rem;">${app.icon}</span>
              <div class="app-mode-name">${app.id}</div>
              <p class="app-mode-desc">${app.description}</p>
            </button>
          `
          ).join("")}
        </div>
      </section>

      <!-- How the Hidden Gem Score works -->
      <section class="surface-card">
        <h2 class="section-heading">How the Hidden Gem Score works</h2>
        <p class="section-sub">Every recommendation is ranked transparently across six weighted signals — no black-box tourist traps.</p>

        <div class="score-layout">
          <div class="score-ring-box">
            <div class="score-ring">
              <div class="score-ring-inner">
                <span class="score-big">91</span>
                <span style="font-size:0.72rem;font-weight:700;color:var(--muted);">GEM SCORE</span>
              </div>
            </div>
            <div style="font-weight:700;font-size:0.95rem;">Transparent Ranking</div>
            <div style="font-size:0.8rem;color:var(--muted);">Tap Explore on any card to inspect its live score breakdown.</div>
          </div>

          <div class="factors-grid">
            ${SCORE_WEIGHTS.map(
              (f) => `
              <div class="factor-card">
                <div class="factor-top">
                  <span>${f.label}</span>
                  <span class="factor-pct">${f.pct}</span>
                </div>
                <div style="font-size:0.8rem;color:var(--muted);">${f.desc}</div>
              </div>
            `
            ).join("")}
          </div>
        </div>
      </section>

      <section class="highlights-grid">
        <div class="highlight-card">
          <div style="font-size:1.4rem;margin-bottom:6px;">🌿</div>
          <h3 style="font-family:var(--font-serif);margin:0 0 6px;">Nature &amp; scenic</h3>
          <p style="margin:0;font-size:0.88rem;color:var(--muted);">Misty hill passes, mangrove creeks, and quiet river islands across all 28 hubs.</p>
        </div>
        <div class="highlight-card">
          <div style="font-size:1.4rem;margin-bottom:6px;">🏛️</div>
          <h3 style="font-family:var(--font-serif);margin:0 0 6px;">Heritage</h3>
          <p style="margin:0;font-size:0.88rem;color:var(--muted);">Buddhist stupas, Vijayanagara forts, and rock-cut cave temples with verified photos.</p>
        </div>
        <div class="highlight-card">
          <div style="font-size:1.4rem;margin-bottom:6px;">🍲</div>
          <h3 style="font-family:var(--font-serif);margin:0 0 6px;">Local food</h3>
          <p style="margin:0;font-size:0.88rem;color:var(--muted);">Morning tiffin lanes, spice yards, Pootharekulu streets, and coastal snacks.</p>
        </div>
        <div class="highlight-card">
          <div style="font-size:1.4rem;margin-bottom:6px;">🧭</div>
          <h3 style="font-family:var(--font-serif);margin:0 0 6px;">Real directions &amp; Reunion</h3>
          <p style="margin:0;font-size:0.88rem;color:var(--muted);">OpenStreetMap, OSRM routing, and live Group Location &amp; Reunion tracking.</p>
        </div>
      </section>
    </div>
  `;
}

function renderDiscoverOrMap(isMapRoute = false) {
  const dest = state.selectedDestination;
  const ranked = filterAndRankPlaces(PLACES, dest, state, state.discoveryMode);
  const displayed = state.onlyNewFilter ? ranked.filter((p) => p.isNew) : ranked;
  const budgetObj = BUDGET_OPTIONS.find((b) => b.id === state.budget) || BUDGET_OPTIONS[2];

  const routeStops = state.routeIds
    .map((id) => PLACES.find((p) => p.id === id))
    .filter(Boolean);

  let totalRouteKm = 0;
  if (routeStops.length) {
    let prev = { lat: dest.lat, lng: dest.lng };
    routeStops.forEach((s) => {
      totalRouteKm += haversineKm(prev.lat, prev.lng, s.lat, s.lng);
      prev = s;
    });
  }

  const activeGroup =
    state.showReunionOnDiscoverMap
      ? state.reunionGroups.find((g) => g.code === state.activeReunionCode) || null
      : null;

  return `
    <div class="container">
      <div class="discover-header">
        <div>
          <h1 class="discover-title">${isMapRoute ? `Explore the map — ${dest.name}` : `Your hidden gems in ${dest.name}`}</h1>
          <div class="discover-meta">
            ${displayed.length} places · from ${escapeHtml(state.fromText || dest.name)} · within ${state.maxDistanceKm} km · up to ${budgetObj.label}
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <select id="quick-dest-switch" class="select-box" style="width:auto;padding:8px 12px;">
            ${DESTINATIONS.map(
              (d) => `<option value="${d.id}" ${d.id === dest.id ? "selected" : ""}>${d.name}</option>`
            ).join("")}
          </select>
          <button class="pill-btn" data-nav="/">Adjust preferences</button>
        </div>
      </div>

      <div class="mode-bar">
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
          <div class="segmented">
            <button class="seg-btn ${state.discoveryMode === "famous" ? "active" : ""}" data-mode="famous">⭐ Famous</button>
            <button class="seg-btn ${state.discoveryMode === "gems" ? "active" : ""}" data-mode="gems">💎 Hidden Gems</button>
            <button class="seg-btn ${state.discoveryMode === "mix" ? "active" : ""}" data-mode="mix">🔀 Mix</button>
          </div>
          <button class="chip ${state.onlyNewFilter ? "active" : ""}" id="btn-toggle-new">✨ +5 Newly Added Only</button>
        </div>

        <label style="display:inline-flex;align-items:center;gap:7px;font-size:0.86rem;font-weight:600;cursor:pointer;">
          <input type="checkbox" id="chk-reunion-overlay" ${state.showReunionOnDiscoverMap ? "checked" : ""} />
          Show Group Reunion pins (${activeGroup?.code || "Off"})
        </label>
      </div>

      <div class="map-shell">
        <div id="yatra-map"></div>
        <div class="map-legend">
          <span class="legend-item">📍 Start</span>
          <span class="legend-item">💎 Hidden Gem</span>
          <span class="legend-item">📌 Famous</span>
          ${activeGroup ? `<span class="legend-item">👥 ${activeGroup.appMode} (${activeGroup.code})</span>` : ""}
        </div>
      </div>

      <!-- Build My Hidden-Gem Route -->
      <section class="route-panel">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
          <div>
            <h3 style="font-family:var(--font-serif);margin:0;font-size:1.25rem;">🗺️ Build My Hidden-Gem Route</h3>
            <p style="margin:3px 0 0;font-size:0.88rem;color:var(--muted);">
              ${
                routeStops.length
                  ? `${routeStops.length} stop(s) · ~${totalRouteKm.toFixed(1)} km total · est. ${Math.max(1, Math.round(totalRouteKm / 32 + routeStops.length * 1.1))} hrs`
                  : "Add places with the Route button to sketch a multi-stop day."
              }
            </p>
          </div>
          ${
            routeStops.length
              ? `<button class="pill-btn" id="btn-clear-route">Clear route</button>`
              : `<button class="pill-btn reunion-pill" data-nav="/reunion">👥 Sync Route with Reunion Group</button>`
          }
        </div>
        ${
          routeStops.length
            ? `<div class="route-stops">
                <span class="route-stop-chip">📍 Start: ${dest.name}</span>
                ${routeStops
                  .map(
                    (s, i) => `
                  <span class="route-stop-chip">
                    ${i + 1}. ${s.name}
                    <button data-remove-route="${s.id}" style="border:none;background:none;font-weight:700;color:var(--danger);padding:0 3px;">✕</button>
                  </span>
                `
                  )
                  .join("")}
              </div>`
            : ""
        }
      </section>

      <div class="places-grid" id="places-grid">
        ${displayed.map((p) => renderPlaceCard(p)).join("")}
      </div>
    </div>
  `;
}

function renderPlaceCard(p) {
  const isSaved = state.savedIds.includes(p.id);
  const inRoute = state.routeIds.includes(p.id);
  const photo = getCachedPhoto(p);

  return `
    <article class="place-card" data-place-id="${p.id}">
      <div class="place-thumb-wrap">
        <img class="place-thumb" src="${photo}" alt="Real photograph of ${escapeHtml(p.name)}" loading="lazy" data-smart-img="${p.id}" />
        <div class="thumb-badges-top">
          <div class="badge-group">
            <span class="badge badge-photo">📷 Real photo</span>
            ${p.isNew ? `<span class="badge badge-new">✨ +5 New</span>` : ""}
            <span class="badge ${p.isFamous ? "badge-famous" : "badge-gem"}">
              ${p.isFamous ? "⭐ Famous" : "💎 Hidden Gem"}
            </span>
          </div>
          <button class="save-heart-btn ${isSaved ? "saved" : ""}" data-save-id="${p.id}" title="Save place">
            ${isSaved ? "♥" : "♡"}
          </button>
        </div>
      </div>

      <div class="place-body">
        <div class="place-top-row">
          <h3 class="place-title">${escapeHtml(p.name)}</h3>
          <span class="score-pill">${p.total || 86}</span>
        </div>
        <div class="place-meta">
          <span>${p.category}</span>
          <span>· ★ ${p.rating.toFixed(1)}</span>
          ${p.distKm != null ? `<span>· ${formatDistance(p.distKm)}</span>` : ""}
          <span>· ${p.costMax === 0 ? "Free" : `~₹${p.costMax}`}</span>
        </div>
        <p class="place-desc">${escapeHtml(p.summary)}</p>
        <div class="place-actions">
          <button class="btn-sm primary" data-explore-btn="${p.id}">Explore</button>
          <button class="btn-sm ${inRoute ? "in-route" : ""}" data-route-btn="${p.id}">
            ${inRoute ? "✓ In route" : "+ Route"}
          </button>
        </div>
      </div>
    </article>
  `;
}

function renderSaved() {
  const savedPlaces = PLACES.filter((p) => state.savedIds.includes(p.id)).map((p) => {
    const dest = DESTINATIONS.find((d) => d.id === p.destinationId) || state.selectedDestination;
    return { ...p, ...computePlaceScore(p, state, dest) };
  });

  return `
    <div class="container">
      <div class="discover-header">
        <div>
          <h1 class="discover-title">Saved places (${savedPlaces.length})</h1>
          <div class="discover-meta">Bookmarked spots stored locally in your browser — no sign-in required.</div>
        </div>
        <button class="pill-btn primary" data-nav="/discover">💎 Discover more</button>
      </div>

      ${
        savedPlaces.length
          ? `<div class="places-grid">${savedPlaces.map((p) => renderPlaceCard(p)).join("")}</div>`
          : `<div class="surface-card" style="text-align:center;padding:48px 24px;">
              <div style="font-size:2.4rem;margin-bottom:8px;">🤍</div>
              <h3 style="font-family:var(--font-serif);margin:0 0 8px;">No saved places yet</h3>
              <p style="color:var(--muted);margin:0 0 18px;">Tap the heart icon on any hidden gem or landmark across all 28 districts to save it here.</p>
              <button class="pill-btn primary" data-nav="/discover">Explore 28 Districts</button>
            </div>`
      }
    </div>
  `;
}

function renderAbout() {
  return `
    <div class="container">
      <section class="surface-card">
        <h1 class="discover-title">About YatraSethu &amp; Scoring</h1>
        <p class="section-sub">
          YatraSethu helps travelers uncover lesser-known trails, heritage ruins, coastal coves, and local food streets across all 23 Andhra Pradesh districts and 5 regional city hubs — paired with real Wikimedia Commons photography and live Group Reunion tools.
        </p>

        <h3 style="font-family:var(--font-serif);margin-top:24px;">Six-Factor Hidden Gem Score</h3>
        <div class="factors-grid" style="margin-bottom:24px;">
          ${SCORE_WEIGHTS.map(
            (f) => `
            <div class="factor-card">
              <div class="factor-top"><span>${f.label}</span><span class="factor-pct">${f.pct}</span></div>
              <div style="font-size:0.82rem;color:var(--muted);">${f.desc}</div>
            </div>
          `
          ).join("")}
        </div>

        <h3 style="font-family:var(--font-serif);margin-top:24px;">Group Location and Reunion Applications</h3>
        <div class="reunion-apps-grid">
          ${REUNION_APPS.map(
            (app) => `
            <div class="app-mode-card">
              <span style="font-size:1.3rem;">${app.icon}</span>
              <div class="app-mode-name">${app.id}</div>
              <p class="app-mode-desc">${app.description}</p>
            </div>
          `
          ).join("")}
        </div>
      </section>
    </div>
  `;
}

function renderModal() {
  if (!state.modalPlaceId) return "";
  const raw = PLACES.find((p) => p.id === state.modalPlaceId);
  if (!raw) return "";
  const dest = DESTINATIONS.find((d) => d.id === raw.destinationId) || state.selectedDestination;
  const scored = computePlaceScore(raw, state, dest);
  const p = { ...raw, ...scored };
  const isSaved = state.savedIds.includes(p.id);
  const photo = getCachedPhoto(p);

  return `
    <div class="modal-backdrop" id="modal-backdrop">
      <div class="modal-card">
        <div style="position:relative;">
          <img class="modal-hero-img" src="${photo}" alt="${escapeHtml(p.name)}" data-smart-img="${p.id}" />
          <button id="modal-close-btn" style="position:absolute;top:14px;right:14px;width:36px;height:36px;border-radius:50%;border:none;background:rgba(0,0,0,0.65);color:#fff;font-size:1.1rem;">✕</button>
        </div>
        <div class="modal-body">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:8px;">
            <div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
                <span class="badge badge-photo" style="border:1px solid var(--border);">📷 ${p.photoSource}</span>
                ${p.isNew ? `<span class="badge badge-new">✨ Newly Added Place</span>` : ""}
                <span class="badge ${p.isFamous ? "badge-famous" : "badge-gem"}">${p.isFamous ? "⭐ Famous" : "💎 Hidden Gem"}</span>
              </div>
              <h2 style="font-family:var(--font-serif);margin:0;font-size:1.65rem;">${escapeHtml(p.name)}</h2>
              <div style="color:var(--muted);font-size:0.88rem;">${p.destinationName} · ${p.category} · ★ ${p.rating.toFixed(1)} · ${formatDistance(p.distKm)} from center</div>
            </div>
            <div class="score-pill" style="font-size:1.1rem;padding:8px 14px;">Score ${p.total}</div>
          </div>

          <p style="font-size:0.96rem;color:#2D3530;">${escapeHtml(p.wikiExtract || p.summary)}</p>

          <div style="background:var(--bg);border:1px solid var(--border);border-radius:14px;padding:16px;margin:16px 0;">
            <h4 style="margin:0 0 10px;font-family:var(--font-serif);">Hidden Gem Score Breakdown</h4>
            ${SCORE_WEIGHTS.map((w) => {
              const val = p.breakdown[w.key];
              return `
                <div class="breakdown-bar-row">
                  <div style="display:flex;justify-content:space-between;font-size:0.82rem;font-weight:600;">
                    <span>${w.label} (${w.pct})</span>
                    <span>${val}/100</span>
                  </div>
                  <div class="breakdown-bar-track"><div class="breakdown-bar-fill" style="width:${val}%"></div></div>
                </div>
              `;
            }).join("")}
          </div>

          <div style="display:flex;gap:10px;flex-wrap:wrap;">
            <a class="pill-btn primary" href="https://www.openstreetmap.org/directions?to=${p.lat}%2C${p.lng}" target="_blank" rel="noopener">🧭 Get Directions</a>
            <button class="pill-btn" id="modal-save-btn">${isSaved ? "♥ Saved" : "♡ Save Place"}</button>
            <button class="pill-btn reunion-pill" id="modal-meetup-btn">🚩 Set as Reunion Meetup</button>
            <a class="pill-btn" href="${p.wikiUrl}" target="_blank" rel="noopener">📖 Wikipedia</a>
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderFooter() {
  return `
    <footer class="footer">
      <div class="container" style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:12px;">
        <div><strong>YatraSethu</strong> · ${PLACES.length} locations across 28 hubs &amp; Andhra Pradesh districts · Real photos via Wikimedia Commons</div>
        <div>Map data © OpenStreetMap contributors · Leaflet &amp; OSRM · Group Reunion Hub</div>
      </div>
    </footer>
  `;
}

function render() {
  const root = document.getElementById("app");
  let pageHtml = "";
  if (state.route === "/") pageHtml = renderHome();
  else if (state.route === "/discover") pageHtml = renderDiscoverOrMap(false);
  else if (state.route === "/map") pageHtml = renderDiscoverOrMap(true);
  else if (state.route === "/reunion") pageHtml = `<div class="container" id="reunion-root"></div>`;
  else if (state.route === "/saved") pageHtml = renderSaved();
  else if (state.route === "/about") pageHtml = renderAbout();

  root.innerHTML = `${renderNavbar()}<main>${pageHtml}</main>${renderFooter()}${renderModal()}`;

  bindEvents();

  // Post-render map or reunion hub mounting
  if (state.route === "/discover" || state.route === "/map") {
    const dest = state.selectedDestination;
    const ranked = filterAndRankPlaces(PLACES, dest, state, state.discoveryMode);
    const displayed = state.onlyNewFilter ? ranked.filter((p) => p.isNew) : ranked;
    const activeGroup = state.showReunionOnDiscoverMap
      ? state.reunionGroups.find((g) => g.code === state.activeReunionCode) || null
      : null;
    const profile = getOrCreateUserProfile();
    renderPlacesMap({
      containerId: "yatra-map",
      center: dest,
      places: displayed,
      routeIds: state.routeIds,
      reunionGroup: activeGroup,
      currentUserId: profile.id,
      onSelectPlace: (pid) => {
        state.modalPlaceId = pid;
        render();
      },
    });
  } else if (state.route === "/reunion") {
    const reunionRoot = document.getElementById("reunion-root");
    if (reunionRoot) {
      renderReunionHub({
        container: reunionRoot,
        state,
        destinations: DESTINATIONS,
        places: PLACES,
        onStateChange: (patch) => {
          Object.assign(state, patch);
          render();
        },
        onToast: showToast,
        onSelectPlace: (pid) => {
          state.modalPlaceId = pid;
          render();
        },
      });
    }
  }

  // Attach Wikipedia/Commons smart fallback on all rendered images
  document.querySelectorAll("[data-smart-img]").forEach((img) => {
    const pid = img.getAttribute("data-smart-img");
    const place = PLACES.find((x) => x.id === pid);
    if (place) attachSmartImgFallback(img, place);
  });

  renderToast();
}

function bindEvents() {
  document.querySelectorAll("[data-nav]").forEach((el) => {
    el.onclick = (e) => {
      e.preventDefault();
      navigate(el.getAttribute("data-nav"));
    };
  });

  const fromInput = document.getElementById("from-input");
  if (fromInput) {
    fromInput.oninput = () => {
      state.fromText = fromInput.value;
    };
  }

  const toSelect = document.getElementById("to-select");
  if (toSelect) {
    toSelect.onchange = () => {
      const found = DESTINATIONS.find((d) => d.id === toSelect.value);
      if (found) {
        state.selectedDestination = found;
        state.fromText = `${found.name} city centre`;
        render();
      }
    };
  }

  document.querySelectorAll("[data-dest-id]").forEach((btn) => {
    btn.onclick = () => {
      const found = DESTINATIONS.find((d) => d.id === btn.getAttribute("data-dest-id"));
      if (found) {
        state.selectedDestination = found;
        state.fromText = `${found.name} city centre`;
        render();
      }
    };
  });

  document.querySelectorAll("[data-interest]").forEach((btn) => {
    btn.onclick = () => {
      const val = btn.getAttribute("data-interest");
      state.interests = state.interests.includes(val)
        ? state.interests.filter((i) => i !== val)
        : [...state.interests, val];
      render();
    };
  });

  document.querySelectorAll("[data-budget]").forEach((btn) => {
    btn.onclick = () => {
      state.budget = btn.getAttribute("data-budget");
      render();
    };
  });

  document.querySelectorAll("[data-time]").forEach((btn) => {
    btn.onclick = () => {
      state.time = btn.getAttribute("data-time");
      render();
    };
  });

  document.querySelectorAll("[data-maxdist]").forEach((btn) => {
    btn.onclick = () => {
      state.maxDistanceKm = Number(btn.getAttribute("data-maxdist"));
      render();
    };
  });

  const goDiscover = document.getElementById("btn-go-discover");
  if (goDiscover) {
    goDiscover.onclick = () => navigate("/discover");
  }

  document.querySelectorAll("[data-open-reunion-app]").forEach((btn) => {
    btn.onclick = () => {
      state.reunionAppMode = btn.getAttribute("data-open-reunion-app");
      navigate("/reunion");
    };
  });

  const quickDest = document.getElementById("quick-dest-switch");
  if (quickDest) {
    quickDest.onchange = () => {
      const found = DESTINATIONS.find((d) => d.id === quickDest.value);
      if (found) {
        state.selectedDestination = found;
        state.fromText = `${found.name} city centre`;
        render();
      }
    };
  }

  document.querySelectorAll("[data-mode]").forEach((btn) => {
    btn.onclick = () => {
      state.discoveryMode = btn.getAttribute("data-mode");
      render();
    };
  });

  const toggleNewBtn = document.getElementById("btn-toggle-new");
  if (toggleNewBtn) {
    toggleNewBtn.onclick = () => {
      state.onlyNewFilter = !state.onlyNewFilter;
      render();
    };
  }

  const chkReunion = document.getElementById("chk-reunion-overlay");
  if (chkReunion) {
    chkReunion.onchange = () => {
      state.showReunionOnDiscoverMap = chkReunion.checked;
      render();
    };
  }

  document.querySelectorAll("[data-save-id]").forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      toggleSave(btn.getAttribute("data-save-id"));
    };
  });

  document.querySelectorAll("[data-explore-btn]").forEach((btn) => {
    btn.onclick = () => {
      state.modalPlaceId = btn.getAttribute("data-explore-btn");
      render();
    };
  });

  document.querySelectorAll("[data-route-btn]").forEach((btn) => {
    btn.onclick = () => toggleRouteStop(btn.getAttribute("data-route-btn"));
  });

  document.querySelectorAll("[data-remove-route]").forEach((btn) => {
    btn.onclick = () => toggleRouteStop(btn.getAttribute("data-remove-route"));
  });

  const clearRoute = document.getElementById("btn-clear-route");
  if (clearRoute) {
    clearRoute.onclick = () => {
      state.routeIds = [];
      localStorage.setItem(ROUTE_KEY, "[]");
      render();
    };
  }

  const backdrop = document.getElementById("modal-backdrop");
  if (backdrop) {
    backdrop.onclick = (e) => {
      if (e.target === backdrop) {
        state.modalPlaceId = null;
        render();
      }
    };
  }
  const closeModal = document.getElementById("modal-close-btn");
  if (closeModal) {
    closeModal.onclick = () => {
      state.modalPlaceId = null;
      render();
    };
  }
  const modalSave = document.getElementById("modal-save-btn");
  if (modalSave && state.modalPlaceId) {
    modalSave.onclick = () => toggleSave(state.modalPlaceId);
  }
  const modalMeetup = document.getElementById("modal-meetup-btn");
  if (modalMeetup && state.modalPlaceId) {
    modalMeetup.onclick = async () => {
      const place = PLACES.find((x) => x.id === state.modalPlaceId);
      const grp = state.reunionGroups.find((g) => g.code === state.activeReunionCode);
      if (place && grp) {
        const { updateReunionGroup } = await import("./components/reunionHub.js");
        const updated = await updateReunionGroup({
          code: grp.code,
          meetingPoint: {
            ...(grp.meetingPoint || {}),
            name: place.name,
            lat: place.lat,
            lng: place.lng,
            notes: `Meetup set from ${place.destinationName}`,
          },
          alert: {
            sender: getOrCreateUserProfile().name,
            type: "meetup",
            message: `Set meeting point to ${place.name}`,
          },
        });
        state.reunionGroups = state.reunionGroups.map((g) =>
          g.code === updated.code ? updated : g
        );
        state.modalPlaceId = null;
        state.reunionAppMode = "FriendTrack";
        navigate("/reunion");
        showToast(`Meeting point set to ${place.name}`);
      } else {
        state.modalPlaceId = null;
        navigate("/reunion");
      }
    };
  }
}

function escapeHtml(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function init() {
  state.reunionGroups = await fetchAllGroups();
  if (state.reunionGroups.length && !state.reunionGroups.some((g) => g.code === state.activeReunionCode)) {
    state.activeReunionCode = state.reunionGroups[0].code;
  }
  render();

  // Live background sync across browser tabs & backend
  try {
    const ch = new BroadcastChannel("yatrasethu-reunion");
    ch.onmessage = async () => {
      state.reunionGroups = await fetchAllGroups();
      if (state.route === "/reunion") render();
    };
  } catch {
    // ignore
  }
}

init();
