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

## Tunnel and autostart

Tunnel `stxry-proxy` (id `c9bd0a41-cf79-4f48-9201-5713ac0710f1`) routes `proxy.learnyai.net` and `proxy2.learnyai.net` to `http://127.0.0.1:8730` (see `cloudflared.yml`). The credentials JSON lives in `~/.cloudflared/` and is never committed.

`install-service.ps1` registers two logon scheduled tasks: `stxry-proxy` (started) and `stxry-tunnel` (registered but DISABLED, not started).

## Cloudflare Access (required before going live)

Do not enable the tunnel until this is done, or the proxy is reachable from the internet without a login.

1. Cloudflare dashboard -> Zero Trust -> Access -> Applications -> Add -> Self-hosted.
2. Name `stxry proxy`, session 30 days, domains `proxy.learnyai.net` and `proxy2.learnyai.net`, path empty.
3. Policy `owner`: Action Allow, Include -> Emails -> the owner's email. Login method: One-time PIN.
4. Settings -> Cookies: SameSite **None**, HttpOnly on, "Enable binding cookie" off.
5. CORS settings: allowed origin `https://cdn.jsdelivr.net`, allow credentials on, methods GET.

Then enable the tunnel:

```powershell
# Enable-ScheduledTask stxry-tunnel; Start-ScheduledTask stxry-tunnel
```

Verify: `curl -sI https://proxy.learnyai.net/health` should be a 302 to `*.cloudflareaccess.com`. After signing in, `/health` returns the JSON. Also test the third-party-cookie case from a jsDelivr page with `credentials:"include"`; if blocked, the app uses the top-level fallback.

### Sign-in per hostname

Each hostname (`proxy.learnyai.net` and `proxy2.learnyai.net`) needs one top-level sign-in at `https://<host>/health` before stxry browser can use it. The `CF_Authorization` cookie is per host, and an unauthenticated cross-origin fetch gets a 302 that fails CORS. Access's CORS settings answer preflights; allowed methods GET and OPTIONS are enough for `/health`.

## How the pieces connect

The Wisp WebSocket is opened by the proxy frame page itself (served from the proxy host), so its Origin is the proxy host, which the guard allows. `cdn.jsdelivr.net` only frames that page and fetches `/health`.

## Known follow-ups

cloudflared 2026.7.3 is outdated (winget does not manage this install). Upgrade manually from https://github.com/cloudflare/cloudflared/releases.
