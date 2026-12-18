// YatraSethu 6-factor Transparent Hidden Gem Score & Distance/Filter Engine

export const INTEREST_OPTIONS = [
  "Nature & hills",
  "Heritage & forts",
  "Temples & spiritual",
  "Beaches & coast",
  "Local street food",
  "Waterfalls & lakes",
  "Wildlife & birds",
  "Arts & crafts",
  "Sunrise & viewpoints",
];

export const BUDGET_OPTIONS = [
  { id: "budget-low", label: "₹0–500", maxCost: 500 },
  { id: "budget-mid", label: "₹500–1,000", maxCost: 1000 },
  { id: "budget-high", label: "₹1,000+", maxCost: 10000 },
];

export const TIME_OPTIONS = [
  { id: "half", label: "Half Day", rank: 1 },
  { id: "full", label: "Full Day", rank: 2 },
  { id: "weekend", label: "Weekend", rank: 3 },
  { id: "multi", label: "2+ Days", rank: 4 },
];

export const DISTANCE_OPTIONS = [
  { label: "10 km", km: 10 },
  { label: "25 km", km: 25 },
  { label: "50 km", km: 50 },
  { label: "100 km", km: 100 },
  { label: "150 km", km: 150 },
  { label: "200 km", km: 200 },
];

export const SCORE_WEIGHTS = [
  { key: "lesserKnown", label: "Lesser-known factor", weight: 0.25, pct: "25%", desc: "Prioritizes authentic spots missed by mass-tourism itineraries." },
  { key: "interestMatch", label: "Interest match", weight: 0.20, pct: "20%", desc: "Aligns place category with your chosen travel interests." },
  { key: "ratingQuality", label: "Rating quality", weight: 0.20, pct: "20%", desc: "Rewards consistently high traveler appreciation and charm." },
  { key: "uniqueness", label: "Uniqueness", weight: 0.15, pct: "15%", desc: "Highlights distinct geology, craft, ecology, or local history." },
  { key: "accessibility", label: "Accessibility", weight: 0.10, pct: "10%", desc: "Balances offbeat serenity with practical trail/road access." },
  { key: "fitScore", label: "Distance + budget fit", weight: 0.10, pct: "10%", desc: "Matches your maximum travel radius and spend comfort." },
];

export function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function bearingDegrees(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const toDeg = (rad) => (rad * 180) / Math.PI;
  const dLng = toRad(lng2 - lng1);
  const y = Math.sin(dLng) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

export function cardinalDirection(deg) {
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return dirs[Math.round(deg / 45) % 8];
}

export function formatDistance(km) {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km.toFixed(1)} km`;
}

export function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function safeHexColor(color, fallback = "#1B4332") {
  return /^#[0-9a-fA-F]{3,8}$/.test(String(color || "")) ? color : fallback;
}

export function computePlaceScore(place, prefs, originCoords) {
  const distKm = originCoords
    ? haversineKm(originCoords.lat, originCoords.lng, place.lat, place.lng)
    : 0;

  const selectedInterests = prefs.interests || [];
  const interestMatch =
    selectedInterests.length === 0
      ? 85
      : selectedInterests.includes(place.category)
        ? 98
        : 64;

  const ratingQuality = Math.min(100, Math.round((place.rating / 5) * 100));
  const budgetObj = BUDGET_OPTIONS.find((b) => b.id === prefs.budget) || BUDGET_OPTIONS[2];
  const budgetFit = place.costMax <= budgetObj.maxCost ? 96 : 62;
  const maxDist = prefs.maxDistanceKm || 200;
  const distFit = distKm <= maxDist ? Math.max(68, Math.round(100 - (distKm / maxDist) * 28)) : 45;
  const fitScore = Math.round((budgetFit + distFit) / 2);

  const breakdown = {
    lesserKnown: place.lesserKnown,
    interestMatch,
    ratingQuality,
    uniqueness: place.uniqueness,
    accessibility: place.accessibility,
    fitScore,
  };

  const total = Math.round(
    SCORE_WEIGHTS.reduce((acc, w) => acc + breakdown[w.key] * w.weight, 0)
  );

  return {
    total,
    distKm,
    breakdown,
  };
}

export function filterAndRankPlaces(allPlaces, destination, prefs, mode = "mix") {
  const destId = destination?.id;
  const origin = { lat: destination.lat, lng: destination.lng };
  const budgetObj = BUDGET_OPTIONS.find((b) => b.id === prefs.budget) || BUDGET_OPTIONS[2];
  const timeRankMap = { half: 1, full: 2, weekend: 3, multi: 4 };
  const userTimeRank = timeRankMap[prefs.time] || 4;
  const maxDist = prefs.maxDistanceKm || 200;

  const candidates = allPlaces
    .filter((p) => p.destinationId === destId)
    .map((p) => {
      const scored = computePlaceScore(p, prefs, origin);
      return { ...p, ...scored };
    })
    .filter((p) => {
      if (mode === "famous" && !p.isFamous) return false;
      if (mode === "gems" && p.isFamous) return false;
      return true;
    });

  // Apply preference filters softly if strict filter yields < 3 items, keeping district discoverable
  const strict = candidates.filter((p) => {
    const withinBudget = p.costMax <= budgetObj.maxCost;
    const withinDist = p.distKm <= maxDist;
    const withinTime = (timeRankMap[p.bestTime] || 1) <= userTimeRank;
    const matchesInterest =
      !prefs.interests?.length || prefs.interests.includes(p.category);
    return withinBudget && withinDist && withinTime && matchesInterest;
  });

  const pool = strict.length >= 3 ? strict : candidates.filter((p) => p.distKm <= Math.max(maxDist, 120));
  const finalPool = pool.length ? pool : candidates;

  return finalPool.sort((a, b) => {
    if (b.total !== a.total) return b.total - a.total;
    return a.distKm - b.distKm;
  });
}
