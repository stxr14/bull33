export async function runBoot(steps, onUpdate = () => {}) {
  const state = { steps: steps.map(({ id, label }) => ({ id, label, status: "pending" })), progress: 0 };
  for (let i = 0; i < steps.length; i++) {
    state.steps[i].status = "running"; onUpdate(state);
    try { const note = await steps[i].run(); state.steps[i].status = "done"; if (note) state.steps[i].note = String(note); }
    catch (err) { state.steps[i].status = "warn"; state.steps[i].note = err?.message ?? "Failed"; }
    state.progress = (i + 1) / steps.length; onUpdate(state);
  }
  return state;
}
