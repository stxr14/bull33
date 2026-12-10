// Soundboard relay for stxry://effects. Two fixed routes, both server-side fetches of myinstants only:
//   GET /sounds?q=<search>&page=<n>  -> { sounds: [{ name, sound }], more }   (scraped from a trending or search page)
//   GET /sound?p=/media/sounds/<file>.mp3  -> the mp3 bytes
// No cookies or caller headers are forwarded; paths are checked against a strict pattern so this can't fetch anything else.

const SITE = "https://www.myinstants.com";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
export const SOUND_PATH = /^\/media\/sounds\/[A-Za-z0-9._~%()!-]{1,200}\.mp3$/;
const PAGE_MAX = 2 * 1024 * 1024, MP3_MAX = 6 * 1024 * 1024, MAX_PAGE = 30, CACHE_MS = 10 * 60_000;

const decodeEntities = (s) => s
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

// Each sound on a myinstants list page is a <div class="instant"> with play('<mp3 path>', ...) and an .instant-link title.
export function parseInstants(html) {
  const out = [], seen = new Set();
  for (const block of String(html).split('<div class="instant">').slice(1)) {
    const p = /play\('([^']+)'/.exec(block)?.[1];
    const n = /class="instant-link[^"]*"[^>]*>([^<]{1,200})<\/a>/.exec(block)?.[1];
    if (!p || !n || !SOUND_PATH.test(p) || seen.has(p)) continue;
    seen.add(p);
    out.push({ name: decodeEntities(n).trim().slice(0, 120), path: p });
  }
  return out;
}

export function listUrl(q, page) {
  const query = String(q ?? "").trim().slice(0, 80);
  const p = page > 1 ? `page=${page}` : "";
  return query ? `${SITE}/en/search/?name=${encodeURIComponent(query)}${p ? `&${p}` : ""}` : `${SITE}/en/index/us/${p ? `?${p}` : ""}`;
}

async function readCapped(body, max) {
  const chunks = []; let total = 0;
  for await (const c of body) {
    total += c.length;
    if (total > max) { body.cancel?.().catch(() => {}); return null; }
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}

const cache = new Map();
async function fetchList(q, page) {
  const url = listUrl(q, page);
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.data;
  const up = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { "User-Agent": UA, Accept: "text/html" }, credentials: "omit", redirect: "follow" });
  // myinstants answers a search with no results (it returns none for explicit words) with a 404 page: that's an empty list, not an error.
  if (up.status === 404) { up.body?.cancel?.().catch(() => {}); const empty = { sounds: [], more: false }; cache.set(url, { at: Date.now(), data: empty }); return empty; }
  if (!up.ok || !up.body) throw new Error(`upstream ${up.status}`);
  const buf = await readCapped(up.body, PAGE_MAX);
  if (!buf) throw new Error("too large");
  const html = buf.toString("utf8");
  const items = parseInstants(html);
  const data = { sounds: items.map((s) => ({ name: s.name, sound: `/sound?p=${encodeURIComponent(s.path)}` })), more: items.length >= 30 && page < MAX_PAGE };
  if (cache.size > 300) cache.clear();
  cache.set(url, { at: Date.now(), data });
  return data;
}

export async function handleSounds(req, res, { origin }) {
  const cors = { "Access-Control-Allow-Origin": origin, "X-Content-Type-Options": "nosniff" };
  const u = new URL(req.url, "http://x");
  if (req.method !== "GET") return res.writeHead(405, cors).end();
  if (u.pathname === "/sounds") {
    const page = Math.min(MAX_PAGE, Math.max(1, Number.parseInt(u.searchParams.get("page") ?? "1", 10) || 1));
    try {
      const data = await fetchList(u.searchParams.get("q"), page);
      res.writeHead(200, { ...cors, "Content-Type": "application/json", "Cache-Control": "public, max-age=300" }).end(JSON.stringify(data));
    } catch {
      res.writeHead(502, { ...cors, "Content-Type": "application/json" }).end(JSON.stringify({ error: "soundboard unavailable" }));
    }
    return;
  }
  // /sound
  const p = u.searchParams.get("p") ?? "";
  if (!SOUND_PATH.test(p)) return res.writeHead(404, cors).end();
  try {
    const up = await fetch(SITE + p, { signal: AbortSignal.timeout(10000), headers: { "User-Agent": UA, Accept: "audio/*" }, credentials: "omit" });
    const type = up.headers.get("content-type") ?? "";
    if (!up.ok || !up.body || !/^audio\//i.test(type)) return res.writeHead(404, cors).end();
    const buf = await readCapped(up.body, MP3_MAX);
    if (!buf) return res.writeHead(413, cors).end();
    res.writeHead(200, { ...cors, "Content-Type": "audio/mpeg", "Content-Length": buf.length, "Cache-Control": "public, max-age=86400" }).end(buf);
  } catch { if (!res.headersSent) res.writeHead(502, cors).end(); }
}
