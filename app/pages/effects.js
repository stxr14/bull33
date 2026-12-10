import { mount as mountWeb } from "./web.js";

// Voicy: myinstants is broken through the proxy (its ad-recovery script scrambles the page's styles).
const SOUNDBOARD = "https://www.voicy.network/";

// Effects page: the Voicy soundboard through the proxied web view (same frame, fallback, prompts and devtools lock as
// a web tab). The tab keeps showing stxry://effects, so in-page navigation never rewrites the URL bar or title.
export function mount(container, ctx, tab) {
  const fake = Object.create(tab ?? null, {
    url: { value: SOUNDBOARD },
    title: { value: "Effects" },
    setUrl: { value: () => {} },
    setTitle: { value: () => {} },
  });
  const web = mountWeb(container, ctx, fake);
  return { title: "Effects", onNav: web.onNav, unmount: web.unmount };
}
