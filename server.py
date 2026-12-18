#!/usr/bin/env python3
"""
YatraSethu Local Server
Serves the YatraSethu web application and provides real-time Group Location
and Reunion REST endpoints (FindMe Cloud, FriendTrack, GroupIn, Find Mates, Famtrail).
"""

import json
import os
import random
import string
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

ROOT_DIR = Path(__file__).resolve().parent
DATA_DIR = Path(os.environ.get("YATRASETHU_DATA_DIR", str(ROOT_DIR / "data")))
DATA_FILE = Path(os.environ.get("YATRASETHU_DATA_FILE", str(DATA_DIR / "reunion_state.json")))
LOCK = threading.Lock()
MAX_BODY_BYTES = 65536
ALLOWED_STATIC_PATHS = {"/index.html", "/styles.css"}
SPA_ROUTES = {"/", "/discover", "/map", "/reunion", "/saved", "/about"}


def _now_iso() -> str:
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


def _default_state() -> dict:
    return {
        "groups": {
            "YT-4821": {
                "code": "YT-4821",
                "name": "Araku & Vizag Trail Crew",
                "appMode": "FindMe Cloud",
                "destination": "Visakhapatnam",
                "createdAt": _now_iso(),
                "meetingPoint": {
                    "name": "Kailasagiri Hilltop Viewpoint",
                    "lat": 17.7492,
                    "lng": 83.3422,
                    "notes": "Meet near the ropeway plaza by 4:30 PM",
                    "radiusMeters": 250,
                },
                "members": [
                    {
                        "id": "mem-ananya",
                        "name": "Ananya R.",
                        "role": "Trip Lead",
                        "avatar": "AR",
                        "color": "#1B4332",
                        "lat": 17.7143,
                        "lng": 83.3236,
                        "battery": 86,
                        "status": "Sharing live",
                        "note": "At RK Beach promenade",
                        "trail": [
                            [17.7090, 83.3180],
                            [17.7115, 83.3210],
                            [17.7143, 83.3236],
                        ],
                        "updatedAt": _now_iso(),
                    },
                    {
                        "id": "mem-karthik",
                        "name": "Karthik V.",
                        "role": "Navigator",
                        "avatar": "KV",
                        "color": "#C9971F",
                        "lat": 17.7681,
                        "lng": 83.3853,
                        "battery": 74,
                        "status": "En route",
                        "note": "Leaving Rushikonda viewpoint",
                        "trail": [
                            [17.7810, 83.3855],
                            [17.7740, 83.3850],
                            [17.7681, 83.3853],
                        ],
                        "updatedAt": _now_iso(),
                    },
                    {
                        "id": "mem-meera",
                        "name": "Meera S.",
                        "role": "Family",
                        "avatar": "MS",
                        "color": "#2D8A5E",
                        "lat": 17.7376,
                        "lng": 83.3389,
                        "battery": 92,
                        "status": "Near meeting point",
                        "note": "Near Tenneti Park cliff trail",
                        "trail": [
                            [17.7320, 83.3350],
                            [17.7350, 83.3372],
                            [17.7376, 83.3389],
                        ],
                        "updatedAt": _now_iso(),
                    },
                ],
                "alerts": [
                    {
                        "id": "al-1",
                        "sender": "Ananya R.",
                        "type": "checkin",
                        "message": "Created reunion point at Kailasagiri Hilltop Viewpoint",
                        "time": _now_iso(),
                    }
                ],
            },
            "FM-2026": {
                "code": "FM-2026",
                "name": "Tirumala Family Yatra",
                "appMode": "Famtrail",
                "destination": "Tirupati",
                "createdAt": _now_iso(),
                "meetingPoint": {
                    "name": "Kapila Theertham Courtyard",
                    "lat": 13.6531,
                    "lng": 79.4209,
                    "notes": "Main archway gate by the stone steps",
                    "radiusMeters": 200,
                },
                "members": [
                    {
                        "id": "mem-srinivas",
                        "name": "Srinivas K.",
                        "role": "Parent",
                        "avatar": "SK",
                        "color": "#1B4332",
                        "lat": 13.6458,
                        "lng": 79.4192,
                        "battery": 79,
                        "status": "Walking",
                        "note": "Heading north on Kapila Theertham Rd",
                        "trail": [
                            [13.6380, 79.4180],
                            [13.6420, 79.4187],
                            [13.6458, 79.4192],
                        ],
                        "updatedAt": _now_iso(),
                    },
                    {
                        "id": "mem-divya",
                        "name": "Divya K.",
                        "role": "Family",
                        "avatar": "DK",
                        "color": "#B45309",
                        "lat": 13.6525,
                        "lng": 79.4216,
                        "battery": 88,
                        "status": "Arrived",
                        "note": "Waiting near archway entrance",
                        "trail": [
                            [13.6495, 79.4240],
                            [13.6510, 79.4228],
                            [13.6525, 79.4216],
                        ],
                        "updatedAt": _now_iso(),
                    },
                ],
                "alerts": [
                    {
                        "id": "al-2",
                        "sender": "Divya K.",
                        "type": "checkin",
                        "message": "Arrived safely inside safe-zone radius",
                        "time": _now_iso(),
                    }
                ],
            },
        }
    }


def load_state() -> dict:
    with LOCK:
        DATA_FILE.parent.mkdir(parents=True, exist_ok=True)
        if not DATA_FILE.exists():
            state = _default_state()
            DATA_FILE.write_text(json.dumps(state, indent=2), encoding="utf-8")
            return state
        try:
            return json.loads(DATA_FILE.read_text(encoding="utf-8"))
        except Exception:
            state = _default_state()
            DATA_FILE.write_text(json.dumps(state, indent=2), encoding="utf-8")
            return state


def save_state(state: dict) -> None:
    with LOCK:
        DATA_FILE.parent.mkdir(parents=True, exist_ok=True)
        tmp_file = DATA_FILE.with_suffix(".json.tmp")
        tmp_file.write_text(json.dumps(state, indent=2), encoding="utf-8")
        os.replace(tmp_file, DATA_FILE)


def _generate_code(existing: set[str], prefix: str = "YT") -> str:
    for _ in range(50):
        digits = "".join(random.choices(string.digits, k=4))
        code = f"{prefix}-{digits}"
        if code not in existing:
            return code
    return f"{prefix}-{int(time.time()) % 10000:04d}"


class YatraHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT_DIR), **kwargs)

    def end_headers(self):
        req_path = urlparse(self.path).path
        if req_path.startswith("/api/") or req_path in SPA_ROUTES or req_path == "/index.html":
            self.send_header("Cache-Control", "no-store")
        else:
            self.send_header("Cache-Control", "public, max-age=300")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        self.send_header("Permissions-Policy", "geolocation=(self)")
        super().end_headers()

    def list_directory(self, path):
        self.send_error(403, "Directory listing disabled")
        return None

    def _is_allowed_static(self, req_path: str) -> bool:
        if req_path in ALLOWED_STATIC_PATHS:
            return True
        if req_path.startswith("/src/") and req_path.endswith(".js") and ".." not in req_path:
            return True
        return False

    def _send_json(self, payload: dict, status: int = 200) -> None:
        raw = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def _read_json(self) -> dict:
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0:
            return {}
        if length > MAX_BODY_BYTES:
            raise ValueError("Payload too large")
        body = self.rfile.read(length)
        data = json.loads(body.decode("utf-8"))
        if not isinstance(data, dict):
            raise ValueError("Expected JSON object")
        return data

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/health":
            self._send_json({"ok": True, "service": "YatraSethu"})
            return
        if parsed.path == "/api/reunion/groups":
            state = load_state()
            self._send_json({"groups": list(state["groups"].values())})
            return
        if parsed.path.startswith("/api/reunion/groups/"):
            code = parsed.path.split("/")[-1].upper()
            state = load_state()
            grp = state["groups"].get(code)
            if not grp:
                self._send_json({"error": "Group code not found"}, 404)
                return
            self._send_json({"group": grp})
            return
        if parsed.path == "/favicon.ico":
            self.send_response(204)
            self.end_headers()
            return
        # SPA routing fallback for clean paths
        if parsed.path in SPA_ROUTES:
            self.path = "/index.html"
            super().do_GET()
            return
        if self._is_allowed_static(parsed.path):
            super().do_GET()
            return
        self._send_json({"error": "Not found"}, 404)

    def do_POST(self):
        parsed = urlparse(self.path)
        try:
            body = self._read_json()
        except ValueError as exc:
            status = 413 if "large" in str(exc).lower() else 400
            self._send_json({"error": str(exc)}, status)
            return
        except Exception:
            self._send_json({"error": "Invalid JSON"}, 400)
            return

        state = load_state()

        if parsed.path == "/api/reunion/groups":
            app_mode = body.get("appMode", "GroupIn")
            prefix_map = {
                "FindMe Cloud": "FC",
                "FriendTrack": "FT",
                "GroupIn": "GI",
                "Find Mates": "FM",
                "Famtrail": "FA",
            }
            code = (body.get("code") or "").strip().upper() or _generate_code(
                set(state["groups"].keys()), prefix_map.get(app_mode, "YT")
            )
            member = body.get("member")
            meeting = body.get("meetingPoint")
            group = {
                "code": code,
                "name": body.get("name", f"{app_mode} Group"),
                "appMode": app_mode,
                "destination": body.get("destination", "Visakhapatnam"),
                "createdAt": _now_iso(),
                "meetingPoint": meeting,
                "members": [member] if member else [],
                "alerts": [
                    {
                        "id": f"al-{int(time.time()*1000)}",
                        "sender": member["name"] if member else "Coordinator",
                        "type": "checkin",
                        "message": f"Started {app_mode} room ({code})",
                        "time": _now_iso(),
                    }
                ],
            }
            state["groups"][code] = group
            save_state(state)
            self._send_json({"group": group}, 201)
            return

        if parsed.path == "/api/reunion/groups/join":
            code = (body.get("code") or "").strip().upper()
            grp = state["groups"].get(code)
            if not grp:
                self._send_json({"error": f"No active group found for code {code}"}, 404)
                return
            member = body.get("member")
            if member:
                existing = [m for m in grp["members"] if m["id"] == member["id"]]
                if existing:
                    existing[0].update(member)
                    existing[0]["updatedAt"] = _now_iso()
                else:
                    member["updatedAt"] = _now_iso()
                    grp["members"].append(member)
                grp["alerts"].insert(
                    0,
                    {
                        "id": f"al-{int(time.time()*1000)}",
                        "sender": member["name"],
                        "type": "join",
                        "message": f"Joined via invite code {code}",
                        "time": _now_iso(),
                    },
                )
                grp["alerts"] = grp["alerts"][:25]
                save_state(state)
            self._send_json({"group": grp})
            return

        if parsed.path == "/api/reunion/groups/update":
            code = (body.get("code") or "").strip().upper()
            grp = state["groups"].get(code)
            if not grp:
                self._send_json({"error": "Group not found"}, 404)
                return
            if "appMode" in body:
                grp["appMode"] = body["appMode"]
            if "meetingPoint" in body:
                grp["meetingPoint"] = body["meetingPoint"]
            if "memberUpdate" in body:
                upd = body["memberUpdate"]
                for m in grp["members"]:
                    if m["id"] == upd.get("id"):
                        if "lat" in upd and "lng" in upd:
                            m.setdefault("trail", []).append([upd["lat"], upd["lng"]])
                            m["trail"] = m["trail"][-25:]
                        m.update(upd)
                        m["updatedAt"] = _now_iso()
                        break
            if "alert" in body:
                al = body["alert"]
                al.setdefault("id", f"al-{int(time.time()*1000)}")
                al.setdefault("time", _now_iso())
                grp["alerts"].insert(0, al)
                grp["alerts"] = grp["alerts"][:25]
            save_state(state)
            self._send_json({"group": grp})
            return

        self._send_json({"error": "Not found"}, 404)


def run_server(port: int | None = None, host: str | None = None):
    load_state()
    resolved_port = port if port is not None else int(os.environ.get("PORT", "8765"))
    resolved_host = host if host is not None else os.environ.get(
        "HOST", "0.0.0.0" if "PORT" in os.environ else "127.0.0.1"
    )
    server = ThreadingHTTPServer((resolved_host, resolved_port), YatraHandler)
    print(f"YatraSethu running at http://{resolved_host}:{resolved_port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    import sys

    cli_port = int(sys.argv[1]) if len(sys.argv) > 1 else None
    run_server(port=cli_port)
