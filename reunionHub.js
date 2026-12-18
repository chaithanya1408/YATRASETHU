// Group Location and Reunion Applications Hub
// Implements: FindMe Cloud, FriendTrack, GroupIn, Find Mates, and Famtrail

import {
  bearingDegrees,
  cardinalDirection,
  escapeHtml,
  formatDistance,
  haversineKm,
  safeHexColor,
} from "../scoring.js";
import { renderPlacesMap } from "./mapView.js";

export const REUNION_APPS = [
  {
    id: "FindMe Cloud",
    icon: "☁️",
    tagline: "Live cloud map sync",
    description: "Allows group members to share live locations on a common map.",
  },
  {
    id: "FriendTrack",
    icon: "📍",
    tagline: "Codes & meeting points",
    description: "Supports group location sharing, invitation codes, and meeting points.",
  },
  {
    id: "GroupIn",
    icon: "👥",
    tagline: "Code-based groups",
    description: "Provides group creation through codes and real-time location sharing.",
  },
  {
    id: "Find Mates",
    icon: "🧭",
    tagline: "Direction indicators",
    description: "Helps friends locate one another through group invitations, live locations, and direction indicators.",
  },
  {
    id: "Famtrail",
    icon: "🛡️",
    tagline: "Family trails & safe zones",
    description: "Provides family and friend location sharing through groups and invitation codes.",
  },
];

const LOCAL_GROUPS_KEY = "yatrasethu_reunion_groups_v1";
const USER_PROFILE_KEY = "yatrasethu_reunion_user_v1";

let channel = null;
try {
  channel = new BroadcastChannel("yatrasethu-reunion");
} catch {
  channel = null;
}

export function getOrCreateUserProfile() {
  try {
    const saved = JSON.parse(localStorage.getItem(USER_PROFILE_KEY) || "null");
    if (saved?.id) return saved;
  } catch {
    // ignore
  }
  const fresh = {
    id: `mem-${Math.random().toString(36).slice(2, 8)}`,
    name: "You (Traveler)",
    role: "Explorer",
    avatar: "YOU",
    color: "#1B4332",
  };
  localStorage.setItem(USER_PROFILE_KEY, JSON.stringify(fresh));
  return fresh;
}

export function saveUserProfile(profile) {
  localStorage.setItem(USER_PROFILE_KEY, JSON.stringify(profile));
}

function defaultLocalGroups() {
  const now = new Date().toISOString();
  return {
    "YT-4821": {
      code: "YT-4821",
      name: "Araku & Vizag Trail Crew",
      appMode: "FindMe Cloud",
      destination: "Visakhapatnam",
      createdAt: now,
      meetingPoint: {
        name: "Kailasagiri Hilltop Viewpoint",
        lat: 17.7492,
        lng: 83.3422,
        notes: "Meet near the ropeway plaza by 4:30 PM",
        radiusMeters: 250,
      },
      members: [
        {
          id: "mem-ananya",
          name: "Ananya R.",
          role: "Trip Lead",
          avatar: "AR",
          color: "#1B4332",
          lat: 17.7143,
          lng: 83.3236,
          battery: 86,
          status: "Sharing live",
          note: "At RK Beach promenade",
          trail: [
            [17.709, 83.318],
            [17.7115, 83.321],
            [17.7143, 83.3236],
          ],
          updatedAt: now,
        },
        {
          id: "mem-karthik",
          name: "Karthik V.",
          role: "Navigator",
          avatar: "KV",
          color: "#C9971F",
          lat: 17.7681,
          lng: 83.3853,
          battery: 74,
          status: "En route",
          note: "Leaving Rushikonda viewpoint",
          trail: [
            [17.781, 83.3855],
            [17.774, 83.385],
            [17.7681, 83.3853],
          ],
          updatedAt: now,
        },
        {
          id: "mem-meera",
          name: "Meera S.",
          role: "Family",
          avatar: "MS",
          color: "#2D8A5E",
          lat: 17.7376,
          lng: 83.3389,
          battery: 92,
          status: "Near meeting point",
          note: "Near Tenneti Park cliff trail",
          trail: [
            [17.732, 83.335],
            [17.735, 83.3372],
            [17.7376, 83.3389],
          ],
          updatedAt: now,
        },
      ],
      alerts: [
        {
          id: "al-1",
          sender: "Ananya R.",
          type: "checkin",
          message: "Created reunion point at Kailasagiri Hilltop Viewpoint",
          time: now,
        },
      ],
    },
    "FM-2026": {
      code: "FM-2026",
      name: "Tirumala Family Yatra",
      appMode: "Famtrail",
      destination: "Tirupati",
      createdAt: now,
      meetingPoint: {
        name: "Kapila Theertham Courtyard",
        lat: 13.6531,
        lng: 79.4209,
        notes: "Main archway gate by the stone steps",
        radiusMeters: 200,
      },
      members: [
        {
          id: "mem-srinivas",
          name: "Srinivas K.",
          role: "Parent",
          avatar: "SK",
          color: "#1B4332",
          lat: 13.6458,
          lng: 79.4192,
          battery: 79,
          status: "Walking",
          note: "Heading north on Kapila Theertham Rd",
          trail: [
            [13.638, 79.418],
            [13.642, 79.4187],
            [13.6458, 79.4192],
          ],
          updatedAt: now,
        },
        {
          id: "mem-divya",
          name: "Divya K.",
          role: "Family",
          avatar: "DK",
          color: "#B45309",
          lat: 13.6525,
          lng: 79.4216,
          battery: 88,
          status: "Arrived",
          note: "Waiting near archway entrance",
          trail: [
            [13.6495, 79.424],
            [13.651, 79.4228],
            [13.6525, 79.4216],
          ],
          updatedAt: now,
        },
      ],
      alerts: [
        {
          id: "al-2",
          sender: "Divya K.",
          type: "checkin",
          message: "Arrived safely inside safe-zone radius",
          time: now,
        },
      ],
    },
  };
}

function readLocalGroups() {
  try {
    const raw = JSON.parse(localStorage.getItem(LOCAL_GROUPS_KEY) || "null");
    if (raw && Object.keys(raw).length) return raw;
  } catch {
    // ignore
  }
  const defaults = defaultLocalGroups();
  localStorage.setItem(LOCAL_GROUPS_KEY, JSON.stringify(defaults));
  return defaults;
}

function writeLocalGroups(mapObj) {
  localStorage.setItem(LOCAL_GROUPS_KEY, JSON.stringify(mapObj));
  if (channel) {
    channel.postMessage({ type: "groups-updated" });
  }
}

export async function fetchAllGroups() {
  try {
    const r = await fetch("/api/reunion/groups");
    if (r.ok) {
      const data = await r.json();
      const byCode = {};
      (data.groups || []).forEach((g) => {
        byCode[g.code] = g;
      });
      writeLocalGroups(byCode);
      return data.groups;
    }
  } catch {
    // static mode fallback
  }
  return Object.values(readLocalGroups());
}

export async function createReunionGroup(payload) {
  try {
    const r = await fetch("/api/reunion/groups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (r.ok) {
      const data = await r.json();
      const mapObj = readLocalGroups();
      mapObj[data.group.code] = data.group;
      writeLocalGroups(mapObj);
      return data.group;
    }
  } catch {
    // offline fallback
  }
  const mapObj = readLocalGroups();
  const code =
    (payload.code || "").trim().toUpperCase() ||
    `YT-${Math.floor(1000 + Math.random() * 9000)}`;
  const now = new Date().toISOString();
  const group = {
    code,
    name: payload.name || `${payload.appMode} Group`,
    appMode: payload.appMode || "GroupIn",
    destination: payload.destination || "Visakhapatnam",
    createdAt: now,
    meetingPoint: payload.meetingPoint,
    members: payload.member ? [{ ...payload.member, updatedAt: now }] : [],
    alerts: [
      {
        id: `al-${Date.now()}`,
        sender: payload.member?.name || "Lead",
        type: "checkin",
        message: `Started ${payload.appMode} room (${code})`,
        time: now,
      },
    ],
  };
  mapObj[code] = group;
  writeLocalGroups(mapObj);
  return group;
}

export async function joinReunionGroup(code, member) {
  const clean = (code || "").trim().toUpperCase();
  try {
    const r = await fetch("/api/reunion/groups/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: clean, member }),
    });
    if (r.ok) {
      const data = await r.json();
      const mapObj = readLocalGroups();
      mapObj[clean] = data.group;
      writeLocalGroups(mapObj);
      return data.group;
    }
  } catch {
    // fallback
  }
  const mapObj = readLocalGroups();
  const grp = mapObj[clean];
  if (!grp) throw new Error(`Group code "${clean}" not found.`);
  const existing = grp.members.find((m) => m.id === member.id);
  if (existing) {
    Object.assign(existing, member, { updatedAt: new Date().toISOString() });
  } else {
    grp.members.push({ ...member, updatedAt: new Date().toISOString() });
  }
  grp.alerts.unshift({
    id: `al-${Date.now()}`,
    sender: member.name,
    type: "join",
    message: `Joined via invite code ${clean}`,
    time: new Date().toISOString(),
  });
  writeLocalGroups(mapObj);
  return grp;
}

export async function updateReunionGroup(payload) {
  const clean = (payload.code || "").trim().toUpperCase();
  try {
    const r = await fetch("/api/reunion/groups/update", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, code: clean }),
    });
    if (r.ok) {
      const data = await r.json();
      const mapObj = readLocalGroups();
      mapObj[clean] = data.group;
      writeLocalGroups(mapObj);
      return data.group;
    }
  } catch {
    // fallback
  }
  const mapObj = readLocalGroups();
  const grp = mapObj[clean];
  if (!grp) return null;
  if (payload.appMode) grp.appMode = payload.appMode;
  if (payload.meetingPoint) grp.meetingPoint = payload.meetingPoint;
  if (payload.memberUpdate) {
    const m = grp.members.find((x) => x.id === payload.memberUpdate.id);
    if (m) {
      if (payload.memberUpdate.lat && payload.memberUpdate.lng) {
        m.trail = [...(m.trail || []), [payload.memberUpdate.lat, payload.memberUpdate.lng]].slice(-25);
      }
      Object.assign(m, payload.memberUpdate, { updatedAt: new Date().toISOString() });
    }
  }
  if (payload.alert) {
    grp.alerts.unshift({
      id: `al-${Date.now()}`,
      time: new Date().toISOString(),
      ...payload.alert,
    });
  }
  writeLocalGroups(mapObj);
  return grp;
}

export function renderReunionHub({
  container,
  state,
  destinations,
  places,
  onStateChange,
  onToast,
  onSelectPlace,
}) {
  const profile = getOrCreateUserProfile();
  const groups = state.reunionGroups || [];
  const activeGroup =
    groups.find((g) => g.code === state.activeReunionCode) || groups[0] || null;
  const activeAppMode =
    state.reunionAppMode || activeGroup?.appMode || "FindMe Cloud";

  const activeDest =
    destinations.find((d) => d.name === activeGroup?.destination) ||
    state.selectedDestination;

  const destPlaces = places.filter((p) => p.destinationId === activeDest.id);
  const myMember = activeGroup?.members?.find((m) => m.id === profile.id) || null;
  const referenceUser = myMember || activeGroup?.members?.[0] || null;

  const targetMate =
    activeGroup?.members?.find((m) => m.id === state.targetMateId) ||
    activeGroup?.members?.find((m) => m.id !== referenceUser?.id) ||
    activeGroup?.members?.[0] ||
    null;

  let compassHtml = "";
  if (activeGroup && referenceUser && targetMate && referenceUser.id !== targetMate.id) {
    const deg = bearingDegrees(
      referenceUser.lat,
      referenceUser.lng,
      targetMate.lat,
      targetMate.lng
    );
    const km = haversineKm(
      referenceUser.lat,
      referenceUser.lng,
      targetMate.lat,
      targetMate.lng
    );
    const card = cardinalDirection(deg);
    compassHtml = `
      <div class="compass-box">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="font-size:0.78rem;text-transform:uppercase;letter-spacing:0.06em;opacity:0.8;">Find Mates · Direction Indicator</span>
          <span style="background:rgba(255,255,255,0.16);padding:2px 9px;border-radius:999px;font-size:0.76rem;font-weight:700;">${card} · ${Math.round(deg)}°</span>
        </div>
        <div class="compass-dial">
          <div style="position:absolute;top:6px;left:50%;transform:translateX(-50%);font-size:11px;font-weight:700;opacity:0.7">N</div>
          <div style="position:absolute;bottom:6px;left:50%;transform:translateX(-50%);font-size:11px;font-weight:700;opacity:0.7">S</div>
          <div style="position:absolute;left:8px;top:50%;transform:translateY(-50%);font-size:11px;font-weight:700;opacity:0.7">W</div>
          <div style="position:absolute;right:8px;top:50%;transform:translateY(-50%);font-size:11px;font-weight:700;opacity:0.7">E</div>
          <div class="compass-needle" style="transform:translate(-50%,-100%) rotate(${Math.round(deg)}deg);"></div>
          <div style="position:absolute;top:50%;left:50%;width:14px;height:14px;background:#fff;border-radius:50%;transform:translate(-50%,-50%);"></div>
        </div>
        <div style="text-align:center;">
          <div style="font-weight:700;font-size:1rem;">Locating ${escapeHtml(targetMate.name)}</div>
          <div style="font-size:0.85rem;opacity:0.88;">${formatDistance(km)} away · Head <strong>${card} (${Math.round(deg)}°)</strong></div>
        </div>
      </div>
    `;
  }

  container.innerHTML = `
    <section class="reunion-banner">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap;">
        <div>
          <div class="hero-badge" style="margin-bottom:10px;">👥 Group Location and Reunion Applications</div>
          <h1 style="font-family:var(--font-serif);font-size:clamp(1.7rem,3vw,2.4rem);margin:0 0 8px;">Stay connected on every trail &amp; reunion</h1>
          <p style="margin:0;max-width:740px;opacity:0.92;font-size:0.96rem;">
            Switch seamlessly across <strong>FindMe Cloud</strong>, <strong>FriendTrack</strong>, <strong>GroupIn</strong>, <strong>Find Mates</strong>, and <strong>Famtrail</strong> — share live locations on a common map, create or join groups with invite codes, drop meeting points, and follow live direction indicators.
          </p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="cta-btn light" id="btn-share-gps">📡 Share My Live Location</button>
          <button class="cta-btn outline-light" id="btn-sim-step">🚶 Simulate Group Movement</button>
        </div>
      </div>
    </section>

    <div class="reunion-apps-grid">
      ${REUNION_APPS.map(
        (app) => `
        <button class="app-mode-card ${activeAppMode === app.id ? "active" : ""}" data-app-mode="${app.id}">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span style="font-size:1.35rem;">${app.icon}</span>
            <span style="font-size:0.7rem;font-weight:700;padding:2px 8px;border-radius:999px;background:${activeAppMode === app.id ? "var(--green)" : "var(--surface-soft)"};color:${activeAppMode === app.id ? "#fff" : "var(--muted)"};">${app.tagline}</span>
          </div>
          <div class="app-mode-name">${app.id}</div>
          <p class="app-mode-desc">${app.description}</p>
        </button>
      `
      ).join("")}
    </div>

    <div class="reunion-workspace">
      <div class="reunion-sidebar">
        <!-- Group Code & Creation (GroupIn / FriendTrack / Famtrail) -->
        <div class="surface-card" style="margin-bottom:0;padding:18px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <h3 style="font-family:var(--font-serif);margin:0;font-size:1.15rem;">Group &amp; Invitation Code</h3>
            <span style="font-size:0.76rem;color:var(--emerald);font-weight:700;">● Live Room Sync</span>
          </div>

          <label style="font-size:0.78rem;font-weight:700;color:var(--muted);display:block;margin-bottom:4px;">ACTIVE ROOM</label>
          <select id="reunion-room-select" class="select-box" style="margin-bottom:12px;">
            ${groups
              .map(
                (g) =>
                  `<option value="${escapeHtml(g.code)}" ${g.code === activeGroup?.code ? "selected" : ""}>${escapeHtml(g.code)} — ${escapeHtml(g.name)} (${escapeHtml(g.appMode)})</option>`
              )
              .join("")}
          </select>

          ${
            activeGroup
              ? `<div class="code-banner" style="margin-bottom:12px;">
                  <div>
                    <div style="font-size:0.72rem;font-weight:700;text-transform:uppercase;color:#855808;">Invitation Code</div>
                    <div class="invite-code-text">${escapeHtml(activeGroup.code)}</div>
                  </div>
                  <button class="pill-btn" id="btn-copy-code">📋 Copy</button>
                </div>`
              : ""
          }

          <div style="display:flex;gap:8px;margin-bottom:12px;">
            <input id="join-code-input" class="input-box" placeholder="Enter code (e.g. YT-4821)" style="flex:1;padding:9px 11px;" />
            <button class="btn-sm primary" id="btn-join-code" style="flex:0 0 auto;padding:9px 14px;">Join Code</button>
          </div>

          <details style="background:var(--bg);border:1px solid var(--border);border-radius:12px;padding:10px 12px;">
            <summary style="font-weight:700;font-size:0.86rem;cursor:pointer;color:var(--green);">+ Create New Group with Code</summary>
            <div style="margin-top:10px;display:flex;flex-direction:column;gap:8px;">
              <input id="new-group-name" class="input-box" placeholder="Group name (e.g. Gandikota Weekend)" />
              <select id="new-group-dest" class="select-box">
                ${destinations
                  .map(
                    (d) =>
                      `<option value="${d.name}" ${d.id === activeDest.id ? "selected" : ""}>${d.name}</option>`
                  )
                  .join("")}
              </select>
              <input id="my-display-name" class="input-box" value="${escapeHtml(profile.name)}" placeholder="Your name" />
              <button class="btn-sm primary" id="btn-create-group">Generate Code &amp; Start Room</button>
            </div>
          </details>
        </div>

        <!-- Meeting Point Card (FriendTrack / Famtrail) -->
        ${
          activeGroup
            ? `<div class="surface-card" style="margin-bottom:0;padding:18px;">
                <h3 style="font-family:var(--font-serif);margin:0 0 8px;font-size:1.12rem;">🚩 Meeting Point &amp; Safe Zone</h3>
                <div style="font-weight:700;font-size:0.94rem;color:var(--green);">${escapeHtml(activeGroup.meetingPoint?.name || "Not set")}</div>
                <div style="font-size:0.82rem;color:var(--muted);margin-bottom:10px;">${escapeHtml(activeGroup.meetingPoint?.notes || "Click map or choose a landmark below")}</div>
                <div style="display:flex;gap:8px;margin-bottom:10px;">
                  <select id="mp-place-select" class="select-box" style="padding:8px 10px;font-size:0.84rem;">
                    <option value="">Set meeting point from place...</option>
                    ${destPlaces
                      .map((p) => `<option value="${p.id}">${p.name}</option>`)
                      .join("")}
                  </select>
                  <button class="btn-sm primary" id="btn-set-mp" style="flex:0 0 auto;">Set</button>
                </div>
                <label style="font-size:0.78rem;color:var(--muted);font-weight:700;">Safe-Zone Radius (Famtrail): ${activeGroup.meetingPoint?.radiusMeters || 250} m</label>
                <input id="mp-radius-range" type="range" min="100" max="1000" step="50" value="${activeGroup.meetingPoint?.radiusMeters || 250}" style="width:100%;" />
              </div>`
            : ""
        }

        ${compassHtml}

        <!-- Members List -->
        ${
          activeGroup
            ? `<div class="surface-card" style="margin-bottom:0;padding:18px;">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
                  <h3 style="font-family:var(--font-serif);margin:0;font-size:1.12rem;">Live Members (${activeGroup.members.length})</h3>
                  <button class="pill-btn" id="btn-checkin-pulse" style="padding:5px 11px;font-size:0.78rem;">✓ Check-in</button>
                </div>
                ${activeGroup.members
                  .map((m) => {
                    const mp = activeGroup.meetingPoint;
                    const distToMpKm = mp ? haversineKm(m.lat, m.lng, mp.lat, mp.lng) : 0;
                    const inSafeZone = mp ? distToMpKm * 1000 <= (mp.radiusMeters || 250) : false;
                    const distFromMe =
                      referenceUser && m.id !== referenceUser.id
                        ? (() => {
                            const km = haversineKm(referenceUser.lat, referenceUser.lng, m.lat, m.lng);
                            const deg = bearingDegrees(referenceUser.lat, referenceUser.lng, m.lat, m.lng);
                            return `${cardinalDirection(deg)} · ${formatDistance(km)}`;
                          })()
                        : "Anchor point";
                    return `
                      <div class="member-row">
                        <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                          <div class="member-avatar" style="background:${safeHexColor(m.color, "#1B4332")};">${escapeHtml(m.avatar)}</div>
                          <div style="min-width:0;">
                            <div style="font-weight:700;font-size:0.9rem;">${escapeHtml(m.name)} <span style="font-weight:500;color:var(--muted);font-size:0.76rem;">(${escapeHtml(m.role)})</span></div>
                            <div style="font-size:0.77rem;color:var(--muted);">${escapeHtml(m.note || m.status)} · 🔋 ${Number(m.battery) || 0}%</div>
                            <div style="font-size:0.75rem;color:${inSafeZone ? "var(--emerald)" : "var(--gold)"};font-weight:700;">
                              ${inSafeZone ? "✓ Inside Safe Zone" : `${formatDistance(distToMpKm)} to meetup`} · ${escapeHtml(distFromMe)}
                            </div>
                          </div>
                        </div>
                        ${
                          referenceUser && m.id !== referenceUser.id
                            ? `<button class="btn-sm" data-track-mate="${escapeHtml(m.id)}" style="flex:0 0 auto;padding:6px 10px;font-size:0.76rem;">🧭 Track</button>`
                            : ""
                        }
                      </div>
                    `;
                  })
                  .join("")}
              </div>`
            : ""
        }
      </div>

      <!-- Common Live Map + Activity Feed -->
      <div>
        <div class="surface-card" style="padding:18px;margin-bottom:18px;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
            <div>
              <h3 style="font-family:var(--font-serif);margin:0;font-size:1.25rem;">${escapeHtml(activeAppMode)} — Common Live Map</h3>
              <div style="font-size:0.84rem;color:var(--muted);">
                Showing ${escapeHtml(activeGroup?.name || "Group")} in <strong>${escapeHtml(activeDest.name)}</strong> · Click anywhere on the map to move your pin or update meetup
              </div>
            </div>
            <div style="display:flex;gap:6px;align-items:center;">
              <label style="font-size:0.8rem;font-weight:700;color:var(--muted);">Map click sets:</label>
              <select id="map-click-mode" class="select-box" style="width:auto;padding:6px 10px;font-size:0.82rem;">
                <option value="my-location" ${state.reunionClickMode !== "meeting-point" ? "selected" : ""}>My Live Location</option>
                <option value="meeting-point" ${state.reunionClickMode === "meeting-point" ? "selected" : ""}>Meeting Point</option>
              </select>
            </div>
          </div>

          <div class="map-shell" style="height:460px;margin-bottom:12px;">
            <div id="reunion-map"></div>
            <div class="map-legend">
              <span class="legend-item">👥 Group Members</span>
              <span class="legend-item">🚩 Meeting Point</span>
              <span class="legend-item">💎 Nearby Gems</span>
              ${activeAppMode === "Find Mates" ? `<span class="legend-item">🧭 Direction Vector</span>` : ""}
              ${activeAppMode === "Famtrail" ? `<span class="legend-item">🛡️ Safe-Zone &amp; Trails</span>` : ""}
            </div>
          </div>
        </div>

        <div class="surface-card" style="padding:18px;">
          <h3 style="font-family:var(--font-serif);margin:0 0 10px;font-size:1.15rem;">Live Reunion Activity &amp; Check-ins</h3>
          <div style="display:flex;flex-direction:column;gap:8px;max-height:220px;overflow-y:auto;">
            ${(activeGroup?.alerts || [])
              .slice(0, 8)
              .map(
                (a) => `
              <div style="display:flex;justify-content:space-between;gap:10px;padding:8px 12px;background:var(--bg);border-radius:10px;border:1px solid var(--border);font-size:0.85rem;">
                <div><strong>${escapeHtml(a.sender)}:</strong> ${escapeHtml(a.message)}</div>
                <span style="color:var(--muted);font-size:0.75rem;white-space:nowrap;">${new Date(a.time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
              </div>
            `
              )
              .join("")}
          </div>
        </div>
      </div>
    </div>
  `;

  // Render live map
  renderPlacesMap({
    containerId: "reunion-map",
    center: activeDest,
    places: destPlaces.slice(0, 12),
    reunionGroup: activeGroup ? { ...activeGroup, appMode: activeAppMode } : null,
    currentUserId: profile.id,
    onSelectPlace,
    onMapClick: async (lat, lng) => {
      if (!activeGroup) return;
      const mode = document.getElementById("map-click-mode")?.value || "my-location";
      if (mode === "meeting-point") {
        const updated = await updateReunionGroup({
          code: activeGroup.code,
          meetingPoint: {
            ...(activeGroup.meetingPoint || {}),
            name: "Pinned Reunion Point",
            lat: Number(lat.toFixed(5)),
            lng: Number(lng.toFixed(5)),
            notes: `Dropped on ${activeAppMode} map`,
          },
          alert: {
            sender: profile.name,
            type: "meetup",
            message: "Updated meeting point on the common map",
          },
        });
        onStateChange({ reunionGroups: replaceGroup(groups, updated) });
        onToast("Meeting point updated on common map");
      } else {
        await ensureMyMemberAndUpdate(activeGroup, profile, lat, lng, groups, onStateChange);
        onToast("Updated your live location on the common map");
      }
    },
  });

  // Event bindings
  container.querySelectorAll("[data-app-mode]").forEach((btn) => {
    btn.onclick = async () => {
      const mode = btn.getAttribute("data-app-mode");
      if (activeGroup) {
        const updated = await updateReunionGroup({ code: activeGroup.code, appMode: mode });
        onStateChange({
          reunionAppMode: mode,
          reunionGroups: replaceGroup(groups, updated),
        });
      } else {
        onStateChange({ reunionAppMode: mode });
      }
    };
  });

  const roomSelect = document.getElementById("reunion-room-select");
  if (roomSelect) {
    roomSelect.onchange = () => {
      const chosen = groups.find((g) => g.code === roomSelect.value);
      onStateChange({
        activeReunionCode: roomSelect.value,
        reunionAppMode: chosen?.appMode || activeAppMode,
      });
    };
  }

  const copyBtn = document.getElementById("btn-copy-code");
  if (copyBtn && activeGroup) {
    copyBtn.onclick = async () => {
      try {
        await navigator.clipboard.writeText(activeGroup.code);
      } catch {
        // ignore clipboard block
      }
      onToast(`Invite code ${activeGroup.code} copied!`);
    };
  }

  const joinBtn = document.getElementById("btn-join-code");
  if (joinBtn) {
    joinBtn.onclick = async () => {
      const code = document.getElementById("join-code-input")?.value?.trim();
      if (!code) return;
      try {
        const lat = activeDest.lat + (Math.random() - 0.5) * 0.02;
        const lng = activeDest.lng + (Math.random() - 0.5) * 0.02;
        const joined = await joinReunionGroup(code, {
          ...profile,
          lat,
          lng,
          battery: 94,
          status: "Joined live",
          note: `Connected via ${activeAppMode}`,
          trail: [[lat, lng]],
        });
        const nextGroups = groups.some((g) => g.code === joined.code)
          ? replaceGroup(groups, joined)
          : [...groups, joined];
        onStateChange({
          reunionGroups: nextGroups,
          activeReunionCode: joined.code,
          reunionAppMode: joined.appMode,
        });
        onToast(`Joined group ${joined.code}!`);
      } catch (err) {
        onToast(err.message || "Group code not found");
      }
    };
  }

  const createBtn = document.getElementById("btn-create-group");
  if (createBtn) {
    createBtn.onclick = async () => {
      const name =
        document.getElementById("new-group-name")?.value?.trim() ||
        `${activeDest.name} Reunion`;
      const destName =
        document.getElementById("new-group-dest")?.value || activeDest.name;
      const destObj = destinations.find((d) => d.name === destName) || activeDest;
      const userName =
        document.getElementById("my-display-name")?.value?.trim() || profile.name;
      const initials = userName
        .split(/\s+/)
        .map((w) => w[0])
        .join("")
        .slice(0, 2)
        .toUpperCase();
      const updatedProfile = { ...profile, name: userName, avatar: initials || "ME" };
      saveUserProfile(updatedProfile);

      const firstPlace = places.find((p) => p.destinationId === destObj.id);
      const created = await createReunionGroup({
        name,
        appMode: activeAppMode,
        destination: destObj.name,
        meetingPoint: {
          name: firstPlace ? firstPlace.name : `${destObj.name} Central Point`,
          lat: firstPlace ? firstPlace.lat : destObj.lat,
          lng: firstPlace ? firstPlace.lng : destObj.lng,
          notes: "Created as group reunion hub",
          radiusMeters: 250,
        },
        member: {
          ...updatedProfile,
          lat: destObj.lat - 0.012,
          lng: destObj.lng - 0.01,
          battery: 96,
          status: "Group host",
          note: "Live sharing enabled",
          trail: [[destObj.lat - 0.012, destObj.lng - 0.01]],
        },
      });
      onStateChange({
        reunionGroups: [...groups, created],
        activeReunionCode: created.code,
      });
      onToast(`Created ${created.appMode} group ${created.code}!`);
    };
  }

  const setMpBtn = document.getElementById("btn-set-mp");
  if (setMpBtn && activeGroup) {
    setMpBtn.onclick = async () => {
      const pid = document.getElementById("mp-place-select")?.value;
      const place = places.find((p) => p.id === pid);
      if (!place) return;
      const updated = await updateReunionGroup({
        code: activeGroup.code,
        meetingPoint: {
          ...(activeGroup.meetingPoint || {}),
          name: place.name,
          lat: place.lat,
          lng: place.lng,
          notes: `Meet at ${place.name} (${place.category})`,
        },
        alert: {
          sender: profile.name,
          type: "meetup",
          message: `Set meeting point to ${place.name}`,
        },
      });
      onStateChange({ reunionGroups: replaceGroup(groups, updated) });
      onToast(`Meeting point set to ${place.name}`);
    };
  }

  const radiusInput = document.getElementById("mp-radius-range");
  if (radiusInput && activeGroup) {
    radiusInput.onchange = async () => {
      const radiusMeters = Number(radiusInput.value);
      const updated = await updateReunionGroup({
        code: activeGroup.code,
        meetingPoint: { ...(activeGroup.meetingPoint || {}), radiusMeters },
      });
      onStateChange({ reunionGroups: replaceGroup(groups, updated) });
    };
  }

  const clickModeSel = document.getElementById("map-click-mode");
  if (clickModeSel) {
    clickModeSel.onchange = () => {
      onStateChange({ reunionClickMode: clickModeSel.value });
    };
  }

  container.querySelectorAll("[data-track-mate]").forEach((btn) => {
    btn.onclick = () => {
      onStateChange({
        targetMateId: btn.getAttribute("data-track-mate"),
        reunionAppMode: "Find Mates",
      });
    };
  });

  const gpsBtn = document.getElementById("btn-share-gps");
  if (gpsBtn && activeGroup) {
    gpsBtn.onclick = () => {
      if (!navigator.geolocation) {
        onToast("Browser GPS unavailable — click map to place your pin");
        return;
      }
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          await ensureMyMemberAndUpdate(
            activeGroup,
            profile,
            pos.coords.latitude,
            pos.coords.longitude,
            groups,
            onStateChange
          );
          onToast("Shared your live GPS location!");
        },
        async () => {
          const lat = activeDest.lat + (Math.random() - 0.5) * 0.015;
          const lng = activeDest.lng + (Math.random() - 0.5) * 0.015;
          await ensureMyMemberAndUpdate(activeGroup, profile, lat, lng, groups, onStateChange);
          onToast("GPS blocked; placed simulated live pin in district");
        }
      );
    };
  }

  const simBtn = document.getElementById("btn-sim-step");
  if (simBtn && activeGroup) {
    simBtn.onclick = async () => {
      const mp = activeGroup.meetingPoint || activeDest;
      let latest = activeGroup;
      for (const m of activeGroup.members) {
        const nextLat = m.lat + (mp.lat - m.lat) * 0.25 + (Math.random() - 0.5) * 0.002;
        const nextLng = m.lng + (mp.lng - m.lng) * 0.25 + (Math.random() - 0.5) * 0.002;
        latest = await updateReunionGroup({
          code: activeGroup.code,
          memberUpdate: {
            id: m.id,
            lat: Number(nextLat.toFixed(5)),
            lng: Number(nextLng.toFixed(5)),
            status: "Moving toward meetup",
          },
        });
      }
      onStateChange({ reunionGroups: replaceGroup(groups, latest) });
      onToast("Updated live coordinates & breadcrumb trails");
    };
  }

  const checkinBtn = document.getElementById("btn-checkin-pulse");
  if (checkinBtn && activeGroup) {
    checkinBtn.onclick = async () => {
      const updated = await updateReunionGroup({
        code: activeGroup.code,
        alert: {
          sender: profile.name,
          type: "checkin",
          message: `Checked in live via ${activeAppMode}`,
        },
      });
      onStateChange({ reunionGroups: replaceGroup(groups, updated) });
      onToast("Sent live group check-in!");
    };
  }
}

async function ensureMyMemberAndUpdate(group, profile, lat, lng, groups, onStateChange) {
  const exists = group.members.some((m) => m.id === profile.id);
  let updated;
  if (!exists) {
    updated = await joinReunionGroup(group.code, {
      ...profile,
      lat: Number(lat.toFixed(5)),
      lng: Number(lng.toFixed(5)),
      battery: 95,
      status: "Sharing live",
      note: "Live on common map",
      trail: [[Number(lat.toFixed(5)), Number(lng.toFixed(5))]],
    });
  } else {
    updated = await updateReunionGroup({
      code: group.code,
      memberUpdate: {
        id: profile.id,
        lat: Number(lat.toFixed(5)),
        lng: Number(lng.toFixed(5)),
        status: "Sharing live",
      },
    });
  }
  onStateChange({ reunionGroups: replaceGroup(groups, updated) });
}

function replaceGroup(groups, updated) {
  if (!updated) return groups;
  return groups.map((g) => (g.code === updated.code ? updated : g));
}
