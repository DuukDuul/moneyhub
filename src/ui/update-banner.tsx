import { useEffect, useState } from 'preact/hooks';
import { Icon } from './icons.tsx';
import { applyUpdate, updateStore } from '../pwa/register.ts';

export function UpdateBanner() {
  const [s, setS] = useState(updateStore.get());
  useEffect(() => updateStore.subscribe(setS), []);
  if (!s.waiting) return null;
  return (
    <div class="updatebar" role="status">
      <span class="sq sm acc"><Icon name="download" size={17} /></span>
      <span class="grow">New version</span>
      <button type="button" class="pill" disabled={s.applying} onClick={() => void applyUpdate()}>Update</button>
    </div>
  );
}
