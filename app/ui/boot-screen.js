export function mountBootScreen(root) {
  const el = document.createElement("div");
  el.className = "boot";
  el.innerHTML = `<div class="boot-card"><div class="boot-name">stxr14</div><div class="boot-sub">stxry browser</div>
    <div class="boot-bar"><i></i></div><ul class="boot-steps" role="status" aria-live="polite"></ul><button type="button" class="boot-skip hidden">Click to skip</button></div>`;
  root.append(el);
  const list = el.querySelector(".boot-steps"), bar = el.querySelector(".boot-bar i");
  let skip; const skipped = new Promise((r) => (skip = r));
  setTimeout(() => { el.querySelector(".boot-skip").classList.remove("hidden"); el.classList.add("boot-clickable"); el.addEventListener("click", skip, { once: true }); }, 1000);
  return {
    skipped,
    update(state) {
      bar.style.width = `${Math.round(state.progress * 100)}%`;
      list.replaceChildren(...state.steps.map((s) => {
        const li = document.createElement("li"); li.className = `boot-step ${s.status}`;
        li.innerHTML = `<span class="boot-icon"></span><span class="boot-label"></span><span class="boot-note"></span>`;
        li.querySelector(".boot-label").textContent = s.label; li.querySelector(".boot-note").textContent = s.note ?? "";
        return li;
      }));
    },
    async finish() { el.classList.add("boot-out"); await new Promise((r) => setTimeout(r, 300)); el.remove(); },
  };
}
