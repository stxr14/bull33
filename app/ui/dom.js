// DOM helpers. index.svg is an SVG document, so elements must be created in the XHTML namespace.
import { icon as iconMarkup } from "./icons.js";

const XHTML = "http://www.w3.org/1999/xhtml";

export function el(tag, cls, props) {
  const e = document.createElementNS(XHTML, tag);
  if (cls) e.setAttribute("class", cls);
  if (props) for (const [k, v] of Object.entries(props)) { if (k === "text") e.textContent = v; else e.setAttribute(k, v); }
  return e;
}

// Parses fixed icon markup into a live SVG node (DOMParser, not innerHTML).
export function svgNode(markup) {
  const doc = new DOMParser().parseFromString(markup, "image/svg+xml");
  return document.importNode(doc.documentElement, true);
}

// A Lucide icon wrapped in a span (unknown names fall back to the globe).
export function icon(name, size = 18) {
  const s = el("span", `ico ico-${name}`);
  s.setAttribute("aria-hidden", "true");
  s.append(svgNode(iconMarkup(name, size)));
  return s;
}
