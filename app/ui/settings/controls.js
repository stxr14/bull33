import { el } from "../dom.js";

let uid = 0;

// A settings row: label (and optional hint) on the left, control on the right.
export function row(label, control, hint) {
  const r = el("div", "sm-row");
  const left = el("div", "sm-row-label");
  left.append(el("span", "sm-row-title", { text: label }));
  if (hint) left.append(el("span", "sm-row-hint", { text: hint }));
  r.append(left, control);
  return r;
}

export function section(title, ...children) {
  const s = el("section", "sm-section");
  s.append(el("h3", "sm-h", { text: title }), ...children);
  return s;
}

export const SAVE_FAILED = "Couldn't save";

// onChange may throw (e.g. a failed save): the switch reverts and onError (if any) runs.
export function toggle(label, value, onChange, onError) {
  const b = el("button", "sm-toggle", { type: "button", role: "switch", "aria-label": label, "aria-checked": String(!!value) });
  b.append(el("i", "sm-knob"));
  b.addEventListener("click", () => {
    const next = b.getAttribute("aria-checked") !== "true";
    b.setAttribute("aria-checked", String(next));
    try { onChange(next); } catch { b.setAttribute("aria-checked", String(!next)); onError?.(); }
  });
  return b;
}

export function select(label, options, value, onChange, onError) {
  const wrap = el("span", "sm-select");
  const s = el("select", "", { "aria-label": label });
  for (const [v, text] of options) {
    const o = el("option", "", { value: v, text });
    if (v === value) o.setAttribute("selected", "");
    s.append(o);
  }
  s.value = value;
  let last = value;
  s.addEventListener("change", () => {
    try { onChange(s.value); last = s.value; } catch { s.value = last; onError?.(); }
  });
  wrap.append(s);
  return wrap;
}

export function textInput(label, value, attrs = {}) {
  const i = el("input", "sm-input", { type: "text", "aria-label": label, spellcheck: "false", autocomplete: "off", autocapitalize: "off", ...attrs });
  i.value = value ?? "";
  return i;
}

export function button(text, onClick, cls = "") {
  const b = el("button", `btn ${cls}`.trim(), { type: "button", text });
  b.addEventListener("click", onClick);
  return b;
}

// A polite status line the sections can write messages into ("error" role makes it announced).
export function message() {
  const m = el("div", "sm-msg", { role: "status", id: `sm-msg-${++uid}` });
  return {
    el: m,
    error(text) { m.setAttribute("role", "alert"); m.setAttribute("data-kind", "error"); m.textContent = text; },
    ok(text) { m.setAttribute("role", "status"); m.setAttribute("data-kind", "ok"); m.textContent = text; },
    clear() { m.removeAttribute("data-kind"); m.textContent = ""; },
  };
}

// A compact radio group: options = [[value, text], ...]. onChange may throw (selection reverts, onError runs).
function radioGroup(cls, itemCls, label, options, value, onChange, onError, build) {
  const g = el("div", cls, { role: "radiogroup", "aria-label": label });
  let cur = value;
  const btns = options.map(([v, text]) => {
    const b = el("button", itemCls, { type: "button", role: "radio", "aria-checked": String(v === value), "data-value": String(v) });
    build(b, v, text);
    b.addEventListener("click", () => {
      if (v === cur) return;
      const prev = cur;
      const mark = (x) => btns.forEach(([bv, bb]) => bb.setAttribute("aria-checked", String(bv === x)));
      mark(v); cur = v;
      try { onChange(v); } catch { mark(prev); cur = prev; onError?.(); }
    });
    return [v, b];
  });
  g.append(...btns.map(([, b]) => b));
  return g;
}

export function segmented(label, options, value, onChange, onError) {
  return radioGroup("sm-seg", "", label, options, value, onChange, onError, (b, v, text) => { b.textContent = text; });
}

// Colour dots; options = [[value, name, css colour], ...].
export function swatches(label, options, value, onChange, onError) {
  const colors = Object.fromEntries(options.map(([v, , c]) => [v, c]));
  return radioGroup("sm-swatches", "sm-swatch", label, options.map(([v, n]) => [v, n]), value, onChange, onError, (b, v, text) => {
    b.setAttribute("aria-label", text); b.setAttribute("title", text); b.setAttribute("style", `--sw:${colors[v]}`);
  });
}
