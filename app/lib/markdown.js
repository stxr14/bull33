// Tiny, safe Markdown renderer for AI replies. Every node is built with el() and textContent: model text never
// reaches innerHTML, and the only attributes set from model text are link hrefs that passed safeUrl().
// Supports paragraphs, headings, bold, italic, inline code, fenced code blocks (with Copy), lists, quotes, rules, links.
import { el, icon } from "../ui/dom.js";

// http(s) URLs only, normalised by the URL parser (quotes and spaces come out percent-encoded).
export function safeUrl(raw) {
  try {
    const u = new URL(String(raw));
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : null;
  } catch { return null; }
}

const INLINE = /(`[^`\n]+`)|(\*\*[^\n]+?\*\*)|(__[^\n]+?__)|(\[[^\]\n]+\]\([^)\s]+\))|(\*[^*\n]+\*)|((?<![A-Za-z0-9])_[^_\n]+_(?![A-Za-z0-9]))|(https?:\/\/[^\s<>()]*[^\s<>().,;:!?'"\]*_])/g;

function link(label, url, opts) {
  const href = safeUrl(url);
  if (!href) return document.createTextNode(label);
  const a = el("a", "md-link", { href, rel: "noopener noreferrer", target: "_blank" });
  a.textContent = label;
  a.addEventListener("click", (e) => {
    if (!opts.onLink) return;
    e.preventDefault();
    opts.onLink(href);
  });
  return a;
}

// Inline markup -> array of nodes.
export function inline(text, opts = {}) {
  const out = [];
  let last = 0;
  const re = new RegExp(INLINE.source, "g"); // per call: inline() recurses
  for (let m; (m = re.exec(text)); ) {
    if (m.index > last) out.push(document.createTextNode(text.slice(last, m.index)));
    const [all, code, bold, bold2, lnk, em, em2, auto] = m;
    if (code) out.push(el("code", "md-ic", { text: code.slice(1, -1) }));
    else if (bold || bold2) { const s = el("strong"); s.append(...inline(all.slice(2, -2), opts)); out.push(s); }
    else if (lnk) { const lm = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(lnk); out.push(link(lm[1], lm[2], opts)); }
    else if (em || em2) { const s = el("em"); s.append(...inline(all.slice(1, -1), opts)); out.push(s); }
    else if (auto) out.push(link(auto, auto, opts));
    last = m.index + all.length;
  }
  if (last < text.length) out.push(document.createTextNode(text.slice(last)));
  return out;
}

function codeBlock(lang, code) {
  const box = el("div", "md-code");
  const head = el("div", "md-code-head");
  const copy = el("button", "md-copy", { type: "button", "aria-label": "Copy code", title: "Copy" });
  const label = el("span", "", { text: "Copy" });
  copy.append(icon("copy", 13), label);
  copy.addEventListener("click", () => {
    Promise.resolve(navigator.clipboard?.writeText(code)).then(() => {
      copy.classList.add("done"); label.textContent = "Copied";
      copy.firstChild.replaceWith(icon("check", 13));
      setTimeout(() => { copy.classList.remove("done"); label.textContent = "Copy"; copy.firstChild.replaceWith(icon("copy", 13)); }, 1400);
    }, () => {});
  });
  head.append(el("span", "md-lang", { text: lang || "code" }), copy);
  const pre = el("pre", "md-pre");
  pre.append(el("code", "", { text: code }));
  box.append(head, pre);
  return box;
}

const FENCE = /^\s*(```|~~~)\s*([\w+#.-]*)\s*$/;
const HEADING = /^(#{1,6})\s+(.*)$/;
const ITEM = /^\s*([-*+]|\d{1,9}[.)])\s+(.*)$/;
const QUOTE = /^\s*>\s?(.*)$/;
const RULE = /^\s*([-*_])(\s*\1){2,}\s*$/;

// Markdown text -> DocumentFragment. opts.onLink(url) handles link clicks (stxry opens them as new tabs).
export function renderMarkdown(text, opts = {}) {
  const frag = document.createDocumentFragment();
  const lines = String(text ?? "").replace(/\r\n?/g, "\n").split("\n");
  let para = [];
  const flush = () => {
    if (!para.length) return;
    const p = el("p");
    para.forEach((l, i) => { if (i) p.append(el("br")); p.append(...inline(l, opts)); });
    frag.append(p);
    para = [];
  };
  for (let i = 0; i < lines.length; ) {
    const line = lines[i];
    const fence = FENCE.exec(line);
    if (fence) {
      flush();
      const body = [];
      i++;
      while (i < lines.length && !new RegExp(`^\\s*${fence[1]}\\s*$`).test(lines[i])) body.push(lines[i++]);
      i++; // closing fence (or past the end while still streaming)
      frag.append(codeBlock(fence[2], body.join("\n")));
      continue;
    }
    if (!line.trim()) { flush(); i++; continue; }
    if (RULE.test(line)) { flush(); frag.append(el("hr")); i++; continue; }
    const h = HEADING.exec(line);
    if (h) {
      flush();
      const n = el(`h${Math.min(6, h[1].length + 2)}`, "md-h");
      n.append(...inline(h[2], opts));
      frag.append(n); i++; continue;
    }
    if (ITEM.test(line)) {
      flush();
      const ordered = /\d/.test(ITEM.exec(line)[1]);
      const list = el(ordered ? "ol" : "ul", "md-list");
      if (ordered) { const start = parseInt(ITEM.exec(line)[1], 10); if (start > 1) list.setAttribute("start", String(start)); }
      while (i < lines.length) {
        const m = ITEM.exec(lines[i]);
        if (!m || /\d/.test(m[1]) !== ordered) break;
        const li = el("li");
        li.append(...inline(m[2], opts));
        list.append(li); i++;
        // indented continuation lines belong to the item
        while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !ITEM.test(lines[i])) { li.append(el("br"), ...inline(lines[i].trim(), opts)); i++; }
      }
      frag.append(list);
      continue;
    }
    if (QUOTE.test(line)) {
      flush();
      const q = el("blockquote", "md-quote");
      const qs = [];
      while (i < lines.length && QUOTE.test(lines[i])) qs.push(QUOTE.exec(lines[i++])[1]);
      q.append(renderMarkdown(qs.join("\n"), opts));
      frag.append(q);
      continue;
    }
    para.push(line);
    i++;
  }
  flush();
  return frag;
}
