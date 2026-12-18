# YatraSethu — Discover the Places Tourists Miss

YatraSethu is a full-stack travel discovery and group-reunion web application covering **28 destinations** (5 city hubs + all 23 Andhra Pradesh districts) with **454 real-photo locations** (including **5 newly added places per district**) and an integrated **Group Location and Reunion Applications** hub (`FindMe Cloud`, `FriendTrack`, `GroupIn`, `Find Mates`, and `Famtrail`).

## Folder Structure

```text
yatrasethu/
├── index.html                   # App entry point & Leaflet/fonts
├── styles.css                   # Responsive warm-cream/forest-green theme
├── server.py                    # Production-ready Python 3 web + REST API server
├── render.yaml                  # Render Blueprint deployment config
├── Procfile                     # Process file for Render / Railway
├── .python-version              # Python 3.13.7 runtime pin
├── .env.example                 # Environment variable template
├── .gitignore
├── data/
│   └── reunion_state.json       # Live Group Location & Reunion rooms store
├── scripts/
│   ├── places_seed.py           # 28 destinations & 454 places seed
│   ├── build_catalog.py         # Real photo fetcher (Wikipedia/Wikimedia Commons)
│   └── verify_catalog.py        # Build/catalog integrity check
└── src/
    ├── app.js                   # SPA router, filters, modal, route builder
    ├── scoring.js               # 6-factor Hidden Gem Score & geo math
    ├── photoResolver.js         # Client-side Wikimedia photo fallback
    ├── components/
    │   ├── mapView.js           # Interactive Leaflet + OSM + OSRM map
    │   └── reunionHub.js        # 5 Group Location & Reunion apps UI
    └── data/
        └── catalog.js           # Generated 454-place catalog with real photo URLs
```

## Run Locally

Requires **Python 3.10+** (zero `pip` or `npm` dependencies):

```bash
python server.py
```

Then open: `http://127.0.0.1:8765`

## Deploy Online (Render — Simplest Free Hosting)

1. Push this `yatrasethu` folder to a GitHub repository.
2. Open [Render Dashboard](https://dashboard.render.com) → **New +** → **Blueprint**.
3. Select your repository (Render detects `render.yaml` automatically) and click **Apply**.
4. Share your live `https://<your-app>.onrender.com` URL.
