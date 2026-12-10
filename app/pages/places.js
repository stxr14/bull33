import { el, icon } from "../ui/dom.js";
import { faviconUrl, fallbackBadge } from "../ui/icons.js";
import { listHistory, listBookmarks, removeVisit, removeBookmark, clearHistory, onPlaces, dayLabel, matches, HISTORY_KEY, BOOKMARKS_KEY } from "../lib/places.js";

const KINDS = {
  history: { title: "History", icon: "history", key: HISTORY_KEY, list: listHistory, empty: "Pages you visit show up here", search: "Search history" },
  bookmarks: { title: "Bookmarks", icon: "bookmark", key: BOOKMARKS_KEY, list: listBookmarks, empty: "Bookmark a page with the star in the address bar (Ctrl+D)", search: "Search bookmarks" },
};
const RENDER_LIMIT = 300;

const timeOf = (at) => new Date(at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u; } };

// The site's favicon via the proxy, or a coloured letter badge.
function face(entry, base) {
  const box = el("span", "pl-face");
  const badge = () => {
    const b = fallbackBadge(entry.title, entry.url);
    box.replaceChildren(el("span", "pl-letter", { text: b.letter }));
    box.style.background = b.color;
  };
  const src = faviconUrl(entry.url, base);
  if (!src) { badge(); return box; }
  const img = el("img", "", { src, alt: "", loading: "lazy", referrerpolicy: "no-referrer" });
  img.addEventListener("error", badge, { once: true });
  img.addEventListener("load", () => { if (img.naturalWidth < 2) badge(); }, { once: true });
  box.append(img);
  return box;
}

// stxry://history and stxry://bookmarks: a searchable list; click opens here, middle-click opens a new tab.
export function placesPage(kind) {
  const K = KINDS[kind];
  return {
    mount(container, ctx) {
      const page = el("div", "pl", { "data-kind": kind });
      const head = el("div", "pl-head");
      const badge = el("span", "pl-badge");
      badge.append(icon(K.icon, 18));
      const searchWrap = el("label", "pl-search");
      const search = el("input", "pl-search-input", { type: "text", placeholder: `${K.search}...`, spellcheck: "false", autocomplete: "off", "aria-label": K.search });
      searchWrap.append(icon("search", 14), search);
      head.append(badge, el("h1", "pl-title", { text: K.title }), searchWrap);
      let clearBtn = null, armed = 0;
      if (kind === "history") {
        clearBtn = el("button", "pl-clear", { type: "button" });
        const label = () => clearBtn.replaceChildren(icon("trash-2", 14), el("span", "", { text: armed ? "Click again to clear" : "Clear history" }));
        label();
        clearBtn.addEventListener("click", () => {
          if (!armed) { armed = setTimeout(() => { armed = 0; clearBtn.classList.remove("armed"); label(); }, 3000); clearBtn.classList.add("armed"); label(); return; }
          clearTimeout(armed); armed = 0; clearBtn.classList.remove("armed"); label();
          clearHistory();
        });
        head.append(clearBtn);
      }
      const list = el("div", "pl-list", { role: "list" });
      const scroll = el("div", "pl-scroll");
      scroll.append(list);
      page.append(head, scroll);
      container.append(page);

      const base = () => ctx.servers?.current?.base ?? null;
      const open = (url, newTab) => ctx.shell?.open(url, { newTab });

      function row(entry) {
        const r = el("div", "pl-row", { role: "listitem" });
        const link = el("button", "pl-link", { type: "button", title: entry.url });
        const text = el("span", "pl-text");
        text.append(el("span", "pl-name", { text: entry.title }), el("span", "pl-host", { text: hostOf(entry.url) }));
        link.append(face(entry, base()), text);
        if (kind === "history") link.append(el("span", "pl-time", { text: timeOf(entry.at) }));
        link.addEventListener("click", (e) => open(entry.url, e.ctrlKey || e.metaKey));
        link.addEventListener("auxclick", (e) => { if (e.button === 1) { e.preventDefault(); open(entry.url, true); } });
        const x = el("button", "pl-x", { type: "button", "aria-label": `Remove ${entry.title}`, title: "Remove" });
        x.append(icon("x", 14));
        x.addEventListener("click", () => (kind === "history" ? removeVisit(entry.url, entry.at) : removeBookmark(entry.url)));
        r.append(link, x);
        return r;
      }

      function render() {
        const all = K.list();
        const shown = all.filter((e) => matches(e, search.value)).slice(0, RENDER_LIMIT);
        if (clearBtn) clearBtn.disabled = !all.length;
        const out = [];
        let day = "";
        for (const e of shown) {
          if (kind === "history") {
            const d = dayLabel(e.at);
            if (d !== day) { day = d; out.push(el("div", "pl-day", { text: d })); }
          }
          out.push(row(e));
        }
        if (!shown.length) out.push(el("div", "pl-empty", { text: all.length ? `Nothing matches "${search.value.trim()}"` : K.empty }));
        list.replaceChildren(...out);
      }
      search.addEventListener("input", render);
      search.addEventListener("keydown", (e) => { if (e.key === "Escape" && search.value) { search.value = ""; render(); } });
      const off = onPlaces((key) => { if (key === K.key) render(); });
      render();

      return {
        title: K.title,
        onNav(cmd) { if (cmd === "reload") render(); else if (cmd === "back") ctx.shell?.home?.(); },
        unmount() { off(); clearTimeout(armed); page.remove(); },
      };
    },
  };
}
