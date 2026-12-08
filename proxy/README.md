# stxry home proxy

Node service that serves the Scramjet proxy frame page and a Wisp server. It is meant to sit behind a Cloudflare Tunnel and be iframed by the stxry web app (`https://cdn.jsdelivr.net`).

## Run

```
cd proxy
npm install
npm start          # listens on 127.0.0.1:8730
```

Environment: `PORT` (default 8730), `STXRY_NAME` (label returned by `/health`, default `home`), `STXRY_HOSTS` (public hostnames allowed as Wisp origins).

Stop with Ctrl+C. Logs (Wisp connections, refused streams) go to stdout/stderr; redirect them to a file if you run it in the background.

## Endpoints

- `GET /health` -> `{"ok":true,"name":"...","version":"1"}` (CORS limited to `https://cdn.jsdelivr.net`).
- `GET /` -> proxy frame page. Open with `#u=<encoded https url>`. Only talks to a parent on `https://cdn.jsdelivr.net` via `postMessage`.
- `WS /wisp/` -> Wisp server.
- `/scramjet/`, `/controller/`, `/epoxy/` -> static assets from the installed packages.

## What the guard blocks

- The server binds to loopback only. Expose it with the tunnel, never directly.
- Every hostname is resolved through `netguard.js`; the resolved address is the one connected to (no DNS rebinding gap). Hostnames that resolve to any blocked address are refused.
- `netguard.js` blocks: private (10/8, 172.16/12, 192.168/16, fc00::/7), loopback, link-local (169.254/16, fe80::/10), CGNAT (100.64/10), unspecified, multicast, 192.0.0.0/24, benchmarking (198.18/15), 240/4, NAT64 (64:ff9b::/96), and IPv4-mapped forms of these. It is not a complete list of every IANA special-purpose range (for example documentation ranges are not in it).
- Wisp applies its own address check as well (private, link-local, CGNAT, reserved, multicast, loopback, 6to4, teredo), and literal-IP targets are also run through netguard.
- Stream limits: 50 per host, 400 total per connection.
- The Wisp WebSocket only accepts upgrades whose `Origin` equals this proxy's own origin: `https://<Host>` for hosts in `STXRY_HOSTS` (comma separated, default `proxy.learnyai.net,proxy2.learnyai.net`), or `http://127.0.0.1:<port>` / `http://localhost:<port>` locally. A missing or foreign Origin is refused, so other sites in a signed-in browser cannot use the proxy as a relay.
- UDP streams are disabled.
- Static files cannot escape their package/public directories.
