import { el as make, svgNode } from "./dom.js";

const SVG_NS = "http://www.w3.org/2000/svg";
// Checkmark drawn with stroke-dashoffset once a step is done (static markup, never settings text).
const CHECK = `<svg xmlns="${SVG_NS}" class="boot-check" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path pathLength="1" d="M20 6 9 17l-5-5"/></svg>`;

export function mountBootScreen(root) {
  const el = make("div", "boot");
  const card = make("div", "boot-card");
  const name = make("div", "boot-name", { "aria-label": "stxry browser" });
  name.append(make("span", "wm-a", { text: "stxry" }), " ", make("span", "wm-b", { text: "browser" }));
  const barWrap = make("div", "boot-bar"), bar = make("i");
  barWrap.append(bar);
  const list = make("ul", "boot-steps", { role: "status", "aria-live": "polite" });
  const skipBtn = make("button", "boot-skip hidden", { type: "button", text: "Click to skip" });
  card.append(name, barWrap, list, skipBtn);
  el.append(card);
  root.append(el);

  let skip; const skipped = new Promise((r) => (skip = r));
  setTimeout(() => { skipBtn.classList.remove("hidden"); el.classList.add("boot-clickable"); el.addEventListener("click", skip, { once: true }); }, 1000);

  const rows = []; // one persistent row per step so the entrance and check animations play once
  return {
    skipped,
    update(state) {
      bar.style.transform = `scaleX(${Math.max(0, Math.min(1, state.progress))})`;
      state.steps.forEach((s, i) => {
        let r = rows[i];
        if (!r) {
          const li = make("li", "boot-step", { style: `--i:${i}` });
          const ico = make("span", "boot-icon"), label = make("span", "boot-label"), note = make("span", "boot-note");
          li.append(ico, label, note);
          list.append(li);
          r = rows[i] = { li, ico, label, note, status: "" };
        }
        if (r.status !== s.status) {
          r.li.setAttribute("class", `boot-step ${s.status}`);
          r.ico.replaceChildren(...(s.status === "done" ? [svgNode(CHECK)] : []));
          r.status = s.status;
        }
        r.label.textContent = s.label;
        r.note.textContent = s.note ?? "";
      });
    },
    async finish() { el.classList.add("boot-out"); await new Promise((r) => setTimeout(r, 300)); el.remove(); },
  };
}
