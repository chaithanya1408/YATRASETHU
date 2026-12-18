// Interactive Leaflet + OpenStreetMap + OSRM map renderer with Reunion & Fallback Canvas support
import {
  bearingDegrees,
  cardinalDirection,
  escapeHtml,
  formatDistance,
  haversineKm,
  safeHexColor,
} from "../scoring.js";

export function renderPlacesMap({
  containerId,
  center,
  places,
  routeIds = [],
  reunionGroup = null,
  currentUserId = null,
  onSelectPlace = null,
  onMapClick = null,
}) {
  const el = document.getElementById(containerId);
  if (!el) return null;

  // Check if Leaflet loaded properly
  if (typeof window.L === "undefined") {
    return renderFallbackMap(el, {
      center,
      places,
      routeIds,
      reunionGroup,
      onSelectPlace,
      onMapClick,
    });
  }

  // Clean up any previous Leaflet instance bound to this container
  if (el._leafletMap) {
    el._leafletMap.remove();
    el._leafletMap = null;
  }

  const L = window.L;
  const map = L.map(containerId, { zoomControl: true }).setView([center.lat, center.lng], 10);
  el._leafletMap = map;

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap contributors",
    maxZoom: 18,
  }).addTo(map);

  const bounds = [];

  // Origin / Start pin
  const originIcon = L.divIcon({
    className: "ys-pin-origin",
    html: `<div style="width:34px;height:34px;border-radius:50%;background:#1B4332;border:2.5px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,0.28);display:flex;align-items:center;justify-content:center;font-size:15px;">📍</div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });
  L.marker([center.lat, center.lng], { icon: originIcon })
    .addTo(map)
    .bindPopup(`<strong>Start: ${escapeHtml(center.name)}</strong>`);
  bounds.push([center.lat, center.lng]);

  // Place pins
  places.forEach((p) => {
    const isGem = !p.isFamous;
    const inRoute = routeIds.includes(p.id);
    const bg = inRoute ? "#1B4332" : isGem ? "#C9971F" : "#2D8A5E";
    const symbol = inRoute ? "🧭" : isGem ? "💎" : "📌";
    const icon = L.divIcon({
      className: "ys-pin",
      html: `<div style="width:32px;height:32px;border-radius:50%;background:${bg};border:2.5px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,0.26);display:flex;align-items:center;justify-content:center;font-size:14px;">${symbol}</div>`,
      iconSize: [32, 32],
      iconAnchor: [16, 16],
    });
    const marker = L.marker([p.lat, p.lng], { icon }).addTo(map);
    marker.bindPopup(
      `<div style="min-width:170px">
        <div style="font-weight:700;margin-bottom:3px">${escapeHtml(p.name)}</div>
        <div style="font-size:12px;color:#555;margin-bottom:6px">${escapeHtml(p.category)} · Score ${p.total || 85}</div>
        <button data-explore-id="${escapeHtml(p.id)}" style="background:#1B4332;color:#fff;border:none;border-radius:8px;padding:5px 10px;font-size:12px;cursor:pointer;">Explore place</button>
      </div>`
    );
    marker.on("popupopen", () => {
      setTimeout(() => {
        const btn = document.querySelector(`[data-explore-id="${p.id}"]`);
        if (btn && onSelectPlace) {
          btn.onclick = () => onSelectPlace(p.id);
        }
      }, 20);
    });
    bounds.push([p.lat, p.lng]);
  });

  // Route polyline (OSRM or straight segments)
  if (routeIds.length >= 1) {
    const stops = routeIds
      .map((id) => places.find((p) => p.id === id))
      .filter(Boolean);
    if (stops.length) {
      const coords = [[center.lat, center.lng], ...stops.map((s) => [s.lat, s.lng])];
      const routeLine = L.polyline(coords, {
        color: "#1B4332",
        weight: 4,
        dashArray: "7 6",
        opacity: 0.85,
      }).addTo(map);

      // Try OSRM road route enhancement asynchronously
      const osrmStr = coords.map(([la, ln]) => `${ln},${la}`).join(";");
      fetch(`https://router.project-osrm.org/route/v1/driving/${osrmStr}?overview=full&geometries=geojson`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          const geom = data?.routes?.[0]?.geometry?.coordinates;
          if (geom && geom.length > 1) {
            const latlngs = geom.map(([ln, la]) => [la, ln]);
            routeLine.setLatLngs(latlngs);
            routeLine.setStyle({ dashArray: null, weight: 4.5, color: "#1B4332" });
          }
        })
        .catch(() => {});
    }
  }

  // Reunion Group overlay (FindMe Cloud, FriendTrack, GroupIn, Find Mates, Famtrail)
  if (reunionGroup) {
    const me =
      reunionGroup.members.find((m) => m.id === currentUserId) || reunionGroup.members[0];

    if (reunionGroup.meetingPoint) {
      const mp = reunionGroup.meetingPoint;
      const mpIcon = L.divIcon({
        className: "ys-pin-mp",
        html: `<div style="padding:4px 9px;border-radius:999px;background:#B91C1C;color:#fff;border:2px solid #fff;box-shadow:0 3px 12px rgba(0,0,0,0.3);font-weight:700;font-size:12px;white-space:nowrap;">🚩 ${escapeHtml(mp.name)}</div>`,
        iconSize: [120, 28],
        iconAnchor: [60, 14],
      });
      L.marker([mp.lat, mp.lng], { icon: mpIcon })
        .addTo(map)
        .bindPopup(`<strong>Meeting Point</strong><br/>${escapeHtml(mp.name)}<br/>${escapeHtml(mp.notes || "")}`);
      if (mp.radiusMeters) {
        L.circle([mp.lat, mp.lng], {
          radius: mp.radiusMeters,
          color: "#C9971F",
          fillColor: "#FBBF24",
          fillOpacity: 0.14,
          weight: 2,
          dashArray: "5 5",
        }).addTo(map);
      }
      bounds.push([mp.lat, mp.lng]);
    }

    reunionGroup.members.forEach((m) => {
      // Famtrail breadcrumb history
      if (m.trail && m.trail.length > 1) {
        L.polyline(m.trail, {
          color: m.color || "#2D8A5E",
          weight: 3,
          opacity: 0.65,
          dashArray: "4 5",
        }).addTo(map);
      }

      // Find Mates direction vector from current user to each mate
      if (me && m.id !== me.id && reunionGroup.appMode === "Find Mates") {
        L.polyline(
          [
            [me.lat, me.lng],
            [m.lat, m.lng],
          ],
          {
            color: "#D97706",
            weight: 2.5,
            dashArray: "6 6",
            opacity: 0.85,
          }
        ).addTo(map);
      }

      const distLabel =
        me && m.id !== me.id
          ? (() => {
              const km = haversineKm(me.lat, me.lng, m.lat, m.lng);
              const deg = bearingDegrees(me.lat, me.lng, m.lat, m.lng);
              return `${cardinalDirection(deg)} · ${formatDistance(km)}`;
            })()
          : "You";

      const memberColor = safeHexColor(m.color, "#1B4332");
      const mIcon = L.divIcon({
        className: "ys-member-pin",
        html: `<div style="display:flex;flex-direction:column;align-items:center;">
          <div style="width:36px;height:36px;border-radius:50%;background:${memberColor};color:#fff;border:3px solid #fff;box-shadow:0 3px 12px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;">${escapeHtml(m.avatar)}</div>
          <div style="margin-top:2px;background:rgba(255,255,255,0.95);color:#1E2421;padding:1px 7px;border-radius:999px;font-size:10px;font-weight:700;box-shadow:0 1px 4px rgba(0,0,0,0.18);white-space:nowrap;">${escapeHtml((m.name || "").split(" ")[0])} · ${escapeHtml(distLabel)}</div>
        </div>`,
        iconSize: [70, 54],
        iconAnchor: [35, 18],
      });
      L.marker([m.lat, m.lng], { icon: mIcon })
        .addTo(map)
        .bindPopup(
          `<strong>${escapeHtml(m.name)}</strong> (${escapeHtml(m.role)})<br/>${escapeHtml(m.status)} · 🔋 ${Number(m.battery) || 0}%<br/><em>${escapeHtml(m.note || "")}</em>`
        );
      bounds.push([m.lat, m.lng]);
    });
  }

  if (bounds.length > 1) {
    map.fitBounds(bounds, { padding: [38, 38], maxZoom: 13 });
  }

  if (onMapClick) {
    map.on("click", (e) => onMapClick(e.latlng.lat, e.latlng.lng));
  }

  return map;
}

function renderFallbackMap(el, { center, places, reunionGroup, onSelectPlace, onMapClick }) {
  const allPts = [
    { lat: center.lat, lng: center.lng },
    ...places.map((p) => ({ lat: p.lat, lng: p.lng })),
    ...(reunionGroup?.members || []).map((m) => ({ lat: m.lat, lng: m.lng })),
  ];
  if (reunionGroup?.meetingPoint) {
    allPts.push({ lat: reunionGroup.meetingPoint.lat, lng: reunionGroup.meetingPoint.lng });
  }
  const lats = allPts.map((x) => x.lat);
  const lngs = allPts.map((x) => x.lng);
  const minLat = Math.min(...lats) - 0.05;
  const maxLat = Math.max(...lats) + 0.05;
  const minLng = Math.min(...lngs) - 0.05;
  const maxLng = Math.max(...lngs) + 0.05;

  const toXY = (lat, lng) => ({
    x: 8 + ((lng - minLng) / Math.max(0.001, maxLng - minLng)) * 84,
    y: 90 - ((lat - minLat) / Math.max(0.001, maxLat - minLat)) * 80,
  });

  el.innerHTML = `<div class="fallback-map"><div class="fallback-grid"></div></div>`;
  const canvas = el.firstChild;

  const origPos = toXY(center.lat, center.lng);
  canvas.insertAdjacentHTML(
    "beforeend",
    `<div class="fallback-pin" style="left:${origPos.x}%;top:${origPos.y}%;background:#1B4332" title="${center.name}">📍</div>`
  );

  places.forEach((p) => {
    const pos = toXY(p.lat, p.lng);
    const pin = document.createElement("div");
    pin.className = "fallback-pin";
    pin.style.left = `${pos.x}%`;
    pin.style.top = `${pos.y}%`;
    pin.style.background = p.isFamous ? "#2D8A5E" : "#C9971F";
    pin.title = `${p.name} (Score ${p.total || 85})`;
    pin.textContent = p.isFamous ? "📌" : "💎";
    pin.onclick = (e) => {
      e.stopPropagation();
      onSelectPlace && onSelectPlace(p.id);
    };
    canvas.appendChild(pin);
  });

  if (reunionGroup) {
    if (reunionGroup.meetingPoint) {
      const mp = reunionGroup.meetingPoint;
      const pos = toXY(mp.lat, mp.lng);
      canvas.insertAdjacentHTML(
        "beforeend",
        `<div class="fallback-pin" style="left:${pos.x}%;top:${pos.y}%;background:#B91C1C" title="Meeting: ${mp.name}">🚩</div>`
      );
    }
    reunionGroup.members.forEach((m) => {
      const pos = toXY(m.lat, m.lng);
      canvas.insertAdjacentHTML(
        "beforeend",
        `<div class="fallback-pin" style="left:${pos.x}%;top:${pos.y}%;background:${m.color};color:#fff;font-size:11px;font-weight:700" title="${m.name}">${m.avatar}</div>`
      );
    });
  }

  if (onMapClick) {
    canvas.onclick = (e) => {
      const rect = canvas.getBoundingClientRect();
      const px = ((e.clientX - rect.left) / rect.width) * 100;
      const py = ((e.clientY - rect.top) / rect.height) * 100;
      const lng = minLng + ((px - 8) / 84) * (maxLng - minLng);
      const lat = minLat + ((90 - py) / 80) * (maxLat - minLat);
      onMapClick(lat, lng);
    };
  }
}
