import { el, icon } from "../ui/dom.js";
import { renderMarkdown } from "../lib/markdown.js";
import { askLearny, cancelLearny, newRequestId, MODELS, MAX_MESSAGE } from "../lib/learny.js";

export { learnyAvailable } from "../lib/learny.js";

const STORE = "chats";
const TITLE_LEN = 40;
const newId = () => `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

function iconBtn(name, label, cls, size = 16) {
  const b = el("button", cls, { type: "button", "aria-label": label, title: label });
  b.append(icon(name, size));
  return b;
}

// The block the streaming caret sits at the end of: the deepest last paragraph, list item or code.
function caretHost(body) {
  let n = body.lastElementChild;
  if (!n) return body;
  for (;;) {
    const name = n.localName;
    if (name === "div" && n.classList.contains("md-code")) return n.querySelector("pre code") ?? n;
    if ((name === "ul" || name === "ol" || name === "blockquote") && n.lastElementChild) { n = n.lastElementChild; continue; }
    if (name === "hr") return body;
    return n;
  }
}

// AI page (stxry://ai): Learny AI chat through the stxry proxy. Chats are kept in IndexedDB ("chats" store).
export function mount(container, ctx, tab) {
  const root = el("div", "ai");
  container.append(root);
  let destroyed = false, offChange = null, pollTimer = 0, focusHandler = null;
  let chat = null;           // { id, title, messages: [{role, text}], updated, sessionId }
  let running = null;        // { ac, requestId, base } while a reply streams
  let chats = [];
  let ui = null;

  const base = () => ctx.servers?.current?.base ?? null;
  const motionOn = () => ctx.settings?.animations !== "off" && !matchMedia("(prefers-reduced-motion: reduce)").matches;
  const openLink = (url) => (ctx.shell ? ctx.shell.open(url, { newTab: true }) : window.open(url, "_blank", "noopener"));
  const dropFocus = () => { if (focusHandler) { removeEventListener("focus", focusHandler); focusHandler = null; } };

  // ---------- storage ----------
  async function loadChats() {
    try { chats = ((await ctx.idb?.all(STORE)) ?? []).filter((c) => c && typeof c.id === "string" && Array.isArray(c.messages)); } catch { chats = []; }
    chats.sort((a, b) => (b.updated ?? 0) - (a.updated ?? 0));
  }
  async function saveChat(c) {
    c.updated = Date.now();
    try { await ctx.idb?.set(STORE, c.id, { id: c.id, title: c.title, messages: c.messages, updated: c.updated, sessionId: c.sessionId ?? "" }); } catch { /* storage full or unavailable: the chat still works in memory */ }
    if (!chats.includes(c)) chats.unshift(c);
    chats.sort((a, b) => (b.updated ?? 0) - (a.updated ?? 0));
    renderRecent();
  }

  // ---------- offline / sign-in fallback (same panel as web tabs) ----------
  function showFallback() {
    ui = null;
    dropFocus();
    root.replaceChildren();
    root.classList.add("ai-off");
    const servers = ctx.servers;
    const loginRes = (servers?.results ?? []).find((r) => r.reason === "login");
    const needsLogin = !servers?.current && !!loginRes;
    const box = el("div", "web-fallback");
    const badge = el("div", "web-fb-badge");
    badge.append(icon("sparkles", 26));
    box.append(badge, el("strong", "web-fb-title", { text: "AI" }), el("div", "web-fb-url", { text: "Learny AI runs through your proxy" }),
      el("div", "web-fb-msg", { text: servers ? (needsLogin ? "Sign in to your proxy" : "Proxy offline") : "Proxy is still starting" }));
    const row = el("div", "web-fb-actions");
    if (needsLogin) {
      const b = el("button", "btn btn-primary btn-i", { type: "button" });
      b.append(icon("log-in", 15), el("span", "", { text: "Sign in" }));
      b.addEventListener("click", () => {
        window.open(`${loginRes.base.replace(/\/$/, "")}/health`, "_blank", "noopener");
        dropFocus();
        focusHandler = () => { dropFocus(); recheck(); };
        addEventListener("focus", focusHandler);
      });
      row.append(b);
    }
    const check = el("button", "btn btn-i", { type: "button" });
    check.append(icon("refresh-cw", 15), el("span", "", { text: "Check servers" }));
    check.disabled = !servers;
    check.addEventListener("click", () => recheck());
    row.append(check);
    box.append(row);
    root.append(box);
  }
  async function recheck() {
    try { await ctx.servers?.check(); } catch { /* shown as offline */ }
    if (!destroyed) render();
  }

  // ---------- chat UI ----------
  function build() {
    root.classList.remove("ai-off");
    root.replaceChildren();
    const side = el("aside", "ai-side");
    const brand = el("div", "ai-brand");
    brand.append(el("span", "wm-a ai-brand-a", { text: "stxry" }), el("span", "ai-brand-b", { text: "AI" }));
    const newBtn = el("button", "ai-new", { type: "button" });
    newBtn.append(icon("square-pen", 16), el("span", "", { text: "New chat" }));
    newBtn.addEventListener("click", () => { newChat(); closeSide(); });
    const recent = el("div", "ai-recent", { role: "list", "aria-label": "Recent chats" });
    side.append(brand, newBtn, el("div", "ai-recent-h", { text: "Recent" }), recent);

    const scrim = el("div", "ai-scrim");
    scrim.addEventListener("click", () => closeSide());

    const main = el("section", "ai-main");
    const top = el("div", "ai-top");
    const toggle = iconBtn("panel-left", "Chats", "ai-toggle", 18);
    toggle.addEventListener("click", () => root.classList.toggle("side-open"));
    top.append(toggle);
    const scroll = el("div", "ai-scroll");
    const empty = el("div", "ai-empty");
    const h = el("h1", "ai-empty-h");
    h.append(el("span", "ai-accent", { text: "What" }), document.createTextNode(" can I help with?"));
    empty.append(h);
    const msgs = el("div", "ai-msgs", { role: "log", "aria-live": "polite" });
    scroll.append(empty, msgs);

    const composer = el("div", "ai-composer");
    const box = el("div", "ai-box");
    const input = el("textarea", "ai-input", { rows: "1", placeholder: "Ask anything", "aria-label": "Message", maxlength: String(MAX_MESSAGE) });
    const tools = el("div", "ai-tools");
    const model = el("select", "ai-model", { "aria-label": "Model" });
    for (const m of MODELS) model.append(el("option", "", { value: m.id, text: m.name }));
    const sendBtn = iconBtn("arrow-up", "Send", "ai-send", 17);
    tools.append(model, sendBtn);
    box.append(input, tools);
    composer.append(box);
    main.append(top, scroll, composer);
    root.append(side, scrim, main);

    input.addEventListener("input", () => { grow(); syncSend(); });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); }
    });
    sendBtn.addEventListener("click", () => (running ? stop() : submit()));
    let stick = true;
    scroll.addEventListener("scroll", () => { stick = scroll.scrollTop + scroll.clientHeight >= scroll.scrollHeight - 48; });

    ui = { side, recent, scroll, empty, msgs, input, sendBtn, get stick() { return stick; }, set stick(v) { stick = v; } };
    renderRecent();
    renderChat();
    syncSend();
    setTimeout(() => { if (!destroyed && ui) input.focus(); }, 0);
  }

  const closeSide = () => root.classList.remove("side-open");
  function grow() {
    const t = ui.input;
    t.style.height = "auto";
    t.style.height = `${Math.min(t.scrollHeight, 180)}px`;
  }
  function syncSend() {
    if (!ui) return;
    const b = ui.sendBtn;
    const label = running ? "Stop" : "Send";
    b.replaceChildren(icon(running ? "square" : "arrow-up", running ? 14 : 17));
    b.setAttribute("aria-label", label); b.setAttribute("title", label);
    b.classList.toggle("stop", !!running);
    b.disabled = !running && !ui.input.value.trim();
  }
  function scrollDown(force) {
    if (!ui || !(force || ui.stick)) return;
    ui.scroll.scrollTop = ui.scroll.scrollHeight;
    ui.stick = true;
  }

  function renderRecent() {
    if (!ui) return;
    ui.recent.replaceChildren();
    for (const c of chats) {
      const item = el("div", `ai-item${chat?.id === c.id ? " on" : ""}`, { role: "listitem", "data-id": c.id });
      const open = el("button", "ai-item-open", { type: "button", title: c.title });
      open.append(el("span", "ai-item-t", { text: c.title || "New chat" }));
      open.addEventListener("click", () => { openChat(c); closeSide(); });
      const del = iconBtn("trash-2", "Delete chat", "ai-item-del", 14);
      del.addEventListener("click", (e) => { e.stopPropagation(); deleteChat(c); });
      item.append(open, del);
      ui.recent.append(item);
    }
  }

  function bubble(role, text) {
    const row = el("div", `ai-msg ai-${role}${motionOn() ? " ai-in" : ""}`);
    const body = el("div", role === "user" ? "ai-bubble" : "ai-reply");
    if (role === "user") body.textContent = text;
    else body.append(renderMarkdown(text, { onLink: openLink }));
    row.append(body);
    ui.msgs.append(row);
    return { row, body };
  }

  function renderChat() {
    if (!ui) return;
    ui.msgs.replaceChildren();
    const has = !!chat?.messages.length;
    ui.empty.classList.toggle("hidden", has);
    root.classList.toggle("ai-has", has);
    if (has) for (const m of chat.messages) bubble(m.role, m.text);
    scrollDown(true);
  }

  function stopRunning() {
    if (!running) return;
    const r = running;
    running = null;
    r.ac.abort();
    cancelLearny(r.base, r.requestId);
  }

  function newChat() {
    stopRunning();
    chat = null;
    renderRecent(); renderChat(); syncSend();
    ui?.input.focus();
  }
  function openChat(c) {
    if (chat?.id === c.id) return;
    stopRunning();
    chat = c;
    renderRecent(); renderChat(); syncSend();
  }
  async function deleteChat(c) {
    if (chat?.id === c.id) { stopRunning(); chat = null; renderChat(); syncSend(); }
    chats = chats.filter((x) => x !== c);
    try { await ctx.idb?.del(STORE, c.id); } catch { /* already gone */ }
    renderRecent();
  }

  function submit() {
    if (!ui || running) return;
    const text = ui.input.value.trim().slice(0, MAX_MESSAGE);
    if (!text) return;
    ui.input.value = ""; grow();
    if (!chat) chat = { id: newId(), title: text.replace(/\s+/g, " ").slice(0, TITLE_LEN), messages: [], updated: Date.now(), sessionId: "" };
    chat.messages.push({ role: "user", text });
    ui.empty.classList.add("hidden");
    root.classList.add("ai-has");
    bubble("user", text);
    scrollDown(true);
    saveChat(chat);
    reply(chat, text);
  }

  // Streams Learny's answer to `text` into a new assistant row.
  async function reply(c, text) {
    const b = base();
    if (!b) { render(); return; }
    const ac = new AbortController();
    const requestId = newRequestId();
    const me = { ac, requestId, base: b };
    running = me;
    syncSend();
    const { row, body } = bubble("assistant", "");
    row.classList.add("ai-streaming");
    const caret = el("span", "ai-caret", { "aria-hidden": "true" });
    const thinking = el("span", "ai-thinking");
    thinking.append(el("i"), el("i"), el("i"));
    body.append(thinking);
    let acc = "", frame = 0;
    const paint = () => {
      frame = 0;
      if (running !== me) return;
      body.replaceChildren(renderMarkdown(acc, { onLink: openLink }));
      caretHost(body).append(caret);
      scrollDown();
    };
    const finish = () => { cancelAnimationFrame(frame); row.classList.remove("ai-streaming"); caret.remove(); thinking.remove(); };
    try {
      const res = await askLearny(b, {
        message: text, sessionId: c.sessionId, requestId, signal: ac.signal,
        onText: (_d, all) => { acc = all; if (!frame) frame = requestAnimationFrame(paint); },
      });
      if (running !== me) return;
      running = null;
      finish();
      body.replaceChildren(renderMarkdown(res.text, { onLink: openLink }));
      c.sessionId = res.sessionId || c.sessionId;
      c.messages.push({ role: "assistant", text: res.text });
      saveChat(c);
    } catch (err) {
      const mine = running === me;
      if (mine) running = null;
      finish();
      const partial = acc || err?.partial || "";
      if (err?.name === "AbortError" || !mine) {
        // Stopped (or the user moved on): keep whatever arrived.
        if (partial) { body.replaceChildren(renderMarkdown(partial, { onLink: openLink })); c.messages.push({ role: "assistant", text: partial }); saveChat(c); }
        else row.remove();
      } else {
        if (partial) body.replaceChildren(renderMarkdown(partial, { onLink: openLink })); else body.replaceChildren();
        const box = el("div", "ai-error", { role: "alert" });
        box.append(icon("circle-alert", 16), el("span", "ai-error-t", { text: err?.message || "Something went wrong" }));
        const retry = el("button", "ai-retry btn-i", { type: "button" });
        retry.append(icon("rotate-cw", 14), el("span", "", { text: "Retry" }));
        retry.addEventListener("click", () => { if (running) return; row.remove(); reply(c, text); });
        box.append(retry);
        body.append(box);
        scrollDown();
      }
    }
    if (!destroyed) syncSend();
  }

  function stop() {
    stopRunning();
    syncSend();
  }

  // ---------- lifecycle ----------
  function render() {
    if (destroyed) return;
    if (!base()) { if (!running) showFallback(); return; }
    if (!ui) build();
  }

  function watchServers() {
    const attach = () => { offChange = ctx.servers.onChange(() => render()); };
    if (ctx.servers) attach();
    else {
      let tries = 0;
      pollTimer = setInterval(() => {
        if (ctx.servers) { clearInterval(pollTimer); pollTimer = 0; attach(); render(); }
        else if (++tries > 240) { clearInterval(pollTimer); pollTimer = 0; }
      }, 500);
    }
  }

  loadChats().then(() => { if (!destroyed) { render(); renderRecent(); } });
  watchServers();

  return {
    title: "AI",
    onNav(cmd) { if (cmd === "reload" && !ui) recheck(); },
    unmount() {
      destroyed = true;
      stopRunning();
      dropFocus();
      clearInterval(pollTimer);
      offChange?.();
      root.remove();
    },
  };
}
