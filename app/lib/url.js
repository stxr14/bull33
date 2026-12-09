export const SEARCH_ENGINES = {
  google: "https://www.google.com/search?q=%s",
  duckduckgo: "https://duckduckgo.com/?q=%s",
  bing: "https://www.bing.com/search?q=%s",
  brave: "https://search.brave.com/search?q=%s",
  yahoo: "https://search.yahoo.com/search?p=%s",
  startpage: "https://www.startpage.com/do/search?q=%s",
  ecosia: "https://www.ecosia.org/search?q=%s",
  ask: "https://www.ask.com/web?q=%s",
};

const INTERNAL = /^stxry:\/\/[a-z]+(\/[a-z0-9]+)?$/;
const HOST = /^([a-z0-9-]+\.)+[a-z]{2,}(:\d{1,5})?(\/.*)?$/i;
const IP = /^\d{1,3}(\.\d{1,3}){3}(:\d+)?(\/.*)?$/;

function search(text, engine) {
  const template = SEARCH_ENGINES[engine] ?? SEARCH_ENGINES.google;
  return { kind: "web", url: template.replace("%s", encodeURIComponent(text)) };
}

export function toNavigation(input, engine) {
  const text = String(input ?? "").trim();
  if (!text) return { kind: "internal", url: "stxry://newtab" };
  if (INTERNAL.test(text)) return { kind: "internal", url: text };
  if (/^https?:\/\//i.test(text)) {
    try {
      const url = new URL(text);
      if (url.hostname === "localhost" || IP.test(url.hostname)) return search(text, engine);
      return { kind: "web", url: url.href };
    } catch { return search(text, engine); }
  }
  if (!/\s/.test(text) && HOST.test(text) && !IP.test(text)) {
    try { return { kind: "web", url: new URL(`https://${text}`).href }; } catch { return search(text, engine); }
  }
  return search(text, engine);
}
