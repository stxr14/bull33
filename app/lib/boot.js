export async function runBoot(steps, onUpdate = () => {}) {
  const emit = () => { try { onUpdate(state); } catch {} };
  const state = { steps: steps.map(({ id, label }) => ({ id, label, status: "pending" })), progress: 0 };
  for (let i = 0; i < steps.length; i++) {
    state.steps[i].status = "running"; emit();
    try { const note = await steps[i].run(); state.steps[i].status = "done"; if (note) state.steps[i].note = String(note); }
    catch (err) { state.steps[i].status = "warn"; state.steps[i].note = err?.message ?? "Failed"; }
    state.progress = (i + 1) / steps.length; emit();
  }
  return state;
}

// Orchestrates boot with click-to-skip. Skip mounts the shell early and hides the screen;
// remaining steps keep running in the background.
export async function bootWithSkip({ steps, ensureShell, screen, onError = () => {} }) {
  const done = runBoot(steps, (s) => screen?.update(s));
  let shell, failed = null;
  const mount = async () => { try { shell = await ensureShell(); } catch (e) { failed = e; } };
  if (screen) {
    const first = await Promise.race([done.then(() => "done"), screen.skipped.then(() => "skip")]);
    if (first === "skip") await mount(); else { await done; await mount(); }
  } else { await done; await mount(); }
  if (failed || !shell) { onError(failed ?? new Error("Interface did not mount")); return { shell: null, done }; }
  if (screen) await screen.finish();
  return { shell, done };
}
