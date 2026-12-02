// Tiny store for "a new version is waiting". Pure, no DOM, so it is easy to test.
export type UpdateState = { waiting: boolean; applying: boolean };

export function createUpdateStore() {
  let state: UpdateState = { waiting: false, applying: false };
  const subs = new Set<(s: UpdateState) => void>();
  const set = (next: UpdateState) => {
    if (next.waiting === state.waiting && next.applying === state.applying) return;
    state = next;
    subs.forEach((f) => f(state));
  };
  return {
    get: () => state,
    subscribe(f: (s: UpdateState) => void) {
      subs.add(f);
      return () => { subs.delete(f); };
    },
    /** A new worker finished installing and is waiting. */
    markWaiting: () => set({ ...state, waiting: true }),
    /** User tapped Update. */
    markApplying: () => set({ ...state, applying: true }),
    /** Reload only after the user asked for it (never on its own). */
    shouldReloadOnControllerChange: () => state.applying,
  };
}
export type UpdateStore = ReturnType<typeof createUpdateStore>;
