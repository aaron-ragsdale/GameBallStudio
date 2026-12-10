"""Local GameBallStudio hub. Run from the repository: python3 hub.py."""
import asyncio, json, math, secrets, socket, re
from pathlib import Path
from aiohttp import web, WSMsgType

ROOT = Path(__file__).resolve().parent
TOKEN = secrets.token_urlsafe(12)
publisher = None
listeners = set()

async def relay(request):
    global publisher
    if request.query.get("key") != TOKEN:
        raise web.HTTPForbidden(text="Incorrect hub key")
    role = request.query.get("role")
    if role not in ("publish", "listen"):
        raise web.HTTPBadRequest()
    if request.headers.get("Origin") != "http://" + request.host:
        raise web.HTTPForbidden(text="Open the local hub website first")
    if role == "publish" and request.remote not in ("127.0.0.1", "::1"):
        raise web.HTTPForbidden(text="Publisher must run on this laptop")
    if role == "publish" and publisher is not None:
        raise web.HTTPConflict(text="One publisher at a time")
    if role == "listen" and len(listeners) >= 8:
        raise web.HTTPServiceUnavailable()
    ws = web.WebSocketResponse(heartbeat=15, max_msg_size=4096)
    if role == "publish":
        publisher = ws
    else:
        listeners.add(ws)
    try:
        await ws.prepare(request)
        async for msg in ws:
            if msg.type != WSMsgType.TEXT or role != "publish":
                continue
            try:
                d = json.loads(msg.data)
                if not isinstance(d, dict) or not all(type(d.get(k)) in (int,float) and math.isfinite(d[k]) for k in ("x","y","z","t")):
                    continue
                kind = d.get("kind", "ball1")
                if kind not in ("ball1", "ball2"):
                    continue
                packet = {k:d[k] for k in ("x","y","z","t")}
                packet["kind"] = kind
                for k in ("gx","gy","gz","air"):
                    if type(d.get(k)) in (int,float) and math.isfinite(d[k]):
                        packet[k] = d[k]
                payload = json.dumps(packet)
            except (ValueError, TypeError, OverflowError):
                continue
            async def send(target):
                try:
                    await asyncio.wait_for(target.send_str(payload), .5)
                except Exception:
                    await target.close()
            await asyncio.gather(*(send(w) for w in list(listeners) if not w.closed))
    finally:
        if publisher is ws:
            publisher = None
        listeners.discard(ws)
    return ws

def serve_file(path):
    # Avoid FileResponse/sendfile and conditional/range handling for this LAN test.
    mime = {".html":"text/html", ".js":"application/javascript", ".css":"text/css"}[path.suffix]
    response = web.Response(body=path.read_bytes(), content_type=mime,
                            charset="utf-8", headers={"Cache-Control":"no-store"})
    response.force_close()
    return response

async def index(request):
    return serve_file(ROOT / "index.html")

async def health(request):
    response = web.Response(text="GameBallStudio hub is reachable\n", headers={"Cache-Control":"no-store"})
    response.force_close()
    return response

async def asset(request):
    name = request.match_info["name"]
    if not re.fullmatch(r"[a-zA-Z0-9_-]+\.(html|js|css)", name):
        raise web.HTTPNotFound()
    path = ROOT / name
    if not path.is_file():
        raise web.HTTPNotFound()
    return serve_file(path)

def local_ip():
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("8.8.8.8",80))
            return s.getsockname()[0]
    except OSError:
        return "YOUR-LAPTOP-IP"

app = web.Application()
app.router.add_get("/", index)
app.router.add_get("/ws", relay)
app.router.add_get("/health", health)
app.router.add_get("/{name}", asset)
if __name__ == "__main__":
    print("GameBallStudio local hub", flush=True)
    print("Laptop Chrome: http://localhost:8080/ball2.html", flush=True)
    print("iPad Safari:   http://" + local_ip() + ":8080/ball2.html", flush=True)
    print("Hub key: " + TOKEN, flush=True)
    web.run_app(app,host="0.0.0.0",port=8080,access_log_format='%a "%r" %s %b')
