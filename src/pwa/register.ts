import { createUpdateStore } from './update-state.ts';

export const updateStore = createUpdateStore();

function watch(reg: ServiceWorkerRegistration) {
  const check = () => { if (reg.waiting && navigator.serviceWorker.controller) updateStore.markWaiting(); };
  check();
  reg.addEventListener('updatefound', () => {
    const w = reg.installing;
    w?.addEventListener('statechange', () => { if (w.state === 'installed') check(); });
  });
}

export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (updateStore.shouldReloadOnControllerChange()) location.reload();
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').then(watch).catch(() => {});
  });
}

/** Tell the waiting worker to take over; the page reloads on controllerchange. */
export async function applyUpdate() {
  const reg = await navigator.serviceWorker.getRegistration();
  if (!reg?.waiting) return;
  updateStore.markApplying();
  reg.waiting.postMessage({ type: 'SKIP_WAITING' });
}
