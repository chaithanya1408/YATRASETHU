// Client-side real photo hydration & fallback using Wikipedia / Wikimedia Commons APIs
const PHOTO_CACHE_KEY = "yatrasethu_photo_cache_v1";
let memCache = {};
try {
  memCache = JSON.parse(localStorage.getItem(PHOTO_CACHE_KEY) || "{}");
} catch {
  memCache = {};
}

function saveCache() {
  try {
    localStorage.setItem(PHOTO_CACHE_KEY, JSON.stringify(memCache));
  } catch {
    // ignore storage quota errors
  }
}

export function getCachedPhoto(place) {
  return memCache[place.id] || place.photoUrl;
}

export async function resolveRealPhoto(place) {
  if (memCache[place.id]) return memCache[place.id];

  // Try Wikipedia REST summary first
  try {
    const slug = encodeURIComponent(place.wikiTitle.replace(/ /g, "_"));
    const resp = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`);
    if (resp.ok) {
      const data = await resp.json();
      const url = data?.thumbnail?.source || data?.originalimage?.source;
      if (url) {
        memCache[place.id] = url;
        saveCache();
        return url;
      }
    }
  } catch {
    // ignore network error
  }

  // Fallback to Wikimedia Commons search
  try {
    const q = encodeURIComponent(`${place.name} Andhra Pradesh filetype:bitmap`);
    const url = `https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrnamespace=6&gsrsearch=${q}&gsrlimit=2&prop=imageinfo&iiprop=url|mime&iiurlwidth=800`;
    const resp = await fetch(url);
    if (resp.ok) {
      const data = await resp.json();
      const pages = Object.values(data?.query?.pages || {});
      for (const p of pages) {
        const info = p.imageinfo?.[0];
        if (info && /^image\/(jpeg|png|webp)/.test(info.mime || "")) {
          const img = info.thumburl || info.url;
          if (img) {
            memCache[place.id] = img;
            saveCache();
            return img;
          }
        }
      }
    }
  } catch {
    // ignore
  }
  return place.photoUrl;
}

export function attachSmartImgFallback(imgEl, place) {
  let retried = false;
  imgEl.addEventListener("error", async () => {
    if (retried) return;
    retried = true;
    const resolved = await resolveRealPhoto(place);
    if (resolved && resolved !== imgEl.src) {
      imgEl.src = resolved;
    }
  });
}
