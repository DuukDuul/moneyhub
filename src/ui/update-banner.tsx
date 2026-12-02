import { useEffect, useState } from 'preact/hooks';
import { applyUpdate, updateStore } from '../pwa/register.ts';

export function UpdateBanner() {
  const [s, setS] = useState(updateStore.get());
  useEffect(() => updateStore.subscribe(setS), []);
  if (!s.waiting) return null;
  return (
    <div class="updatebar" role="status">
      <span>New version</span>
      <button class="navlink end" disabled={s.applying} onClick={() => void applyUpdate()}>Update</button>
    </div>
  );
}
