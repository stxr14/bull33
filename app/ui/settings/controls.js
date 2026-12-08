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

export function toggle(label, value, onChange) {
  const b = el("button", "sm-toggle", { type: "button", role: "switch", "aria-label": label, "aria-checked": String(!!value) });
  b.append(el("i", "sm-knob"));
  b.addEventListener("click", () => {
    const next = b.getAttribute("aria-checked") !== "true";
    b.setAttribute("aria-checked", String(next));
    onChange(next);
  });
  return b;
}

export function select(label, options, value, onChange) {
  const wrap = el("span", "sm-select");
  const s = el("select", "", { "aria-label": label });
  for (const [v, text] of options) {
    const o = el("option", "", { value: v, text });
    if (v === value) o.setAttribute("selected", "");
    s.append(o);
  }
  s.value = value;
  s.addEventListener("change", () => onChange(s.value));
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
