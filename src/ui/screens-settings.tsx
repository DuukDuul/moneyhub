import { useRef, useState } from 'preact/hooks';
import type { Backup } from '../core/index.ts';
import { applyRestore, createBackup, parseBackup, serializeBackup } from '../data/backup.ts';
import { saveSettings, setLastBackup } from '../data/store.ts';
import { Dialog, ErrorNote, Kv, Nav } from './components.tsx';
import { Icon } from './icons.tsx';
import type { Ctx } from './ctx.ts';
import { errorText, navigate } from './ctx.ts';
import { bpsToPercentText, parseSettingsForm } from './forms.ts';
import { displayTimestamp } from './format.ts';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/** Save a backup file. Returns true only if the file was handed over successfully. */
async function saveBackupFile(json: string, name: string): Promise<boolean> {
  const file = new File([json], name, { type: 'application/json' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (typeof nav.share === 'function' && typeof nav.canShare === 'function' && nav.canShare({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: name });
      return true;
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return false;
      // share failed for another reason: fall back to a normal download
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return true;
}

export function SettingsScreen({ ctx }: { ctx: Ctx }) {
  const s = ctx.ledger.settings;
  const [targetPct, setTargetPct] = useState(bpsToPercentText(s.targetBps));
  const [day, setDay] = useState(String(s.cpDay));
  const [month, setMonth] = useState(String(s.cpMonth));
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);

  // settings save immediately on every valid change
  async function change(next: { targetPct: string; day: string; month: string }) {
    setTargetPct(next.targetPct);
    setDay(next.day);
    setMonth(next.month);
    setSaved(false);
    const r = parseSettingsForm(next);
    if (!r.ok) { setError(r.error); return; }
    setError(null);
    const mine = ++seq.current;
    try {
      await saveSettings(ctx.db, r.value);
      await ctx.reload();
      if (mine === seq.current) setSaved(true);
    } catch (e) {
      setError(errorText(e));
    }
  }

  async function backUp() {
    setBusy(true);
    setBackupError(null);
    setMsg(null);
    try {
      const at = new Date().toISOString();
      const backup = await createBackup(ctx.db, at);
      const name = `moneyhub-backup-${ctx.today}.json`;
      const ok = await saveBackupFile(serializeBackup(backup), name);
      if (ok) {
        await setLastBackup(ctx.db, at);
        await ctx.reload();
        setMsg('Backup saved.');
      }
    } catch (e) {
      setBackupError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Nav left={{ label: 'Hub', href: '#/' }} title="Settings" large />
      <h2>Backup</h2>
      <div class="list">
        <div class="row">
          <span class="sq sm mute"><Icon name="clock" size={17} /></span>
          <span class="grow main">Last backup</span>
          <span class="sub num">{s.lastBackup ? displayTimestamp(s.lastBackup) : 'Never'}</span>
        </div>
        <button type="button" class="row rowbtn" disabled={busy} onClick={backUp}>
          <span class="sq sm acc"><Icon name="upload" size={17} /></span>
          <span class="grow main link">Back up to file</span>
        </button>
        <a class="row" href="#/restore">
          <span class="sq sm tnt"><Icon name="download" size={17} /></span>
          <span class="grow main">Restore from file</span><Icon name="chev" size={18} class="chev" />
        </a>
      </div>
      {msg ? <div class="note ok">{msg}</div> : null}
      <ErrorNote text={backupError} />
      <h2>Check points</h2>
      <div class="list">
        <div class="row">
          <span class="sq sm tnt"><Icon name="percent" size={17} /></span>
          <label class="grow main" for="s-target">Yearly target</label>
          <span class="num inl">
            <input
              id="s-target" class="rin s" inputMode="decimal" value={targetPct}
              onInput={(e) => change({ targetPct: (e.target as HTMLInputElement).value, day, month })}
            /> %
          </span>
        </div>
        <div class="row">
          <span class="sq sm tnt"><Icon name="cal" size={17} /></span>
          <label class="grow main" for="s-day">CP day</label>
          <input
            id="s-day" class="rin s" inputMode="numeric" value={day}
            onInput={(e) => change({ targetPct, day: (e.target as HTMLInputElement).value, month })}
          />
        </div>
        <div class="row">
          <span class="sq sm tnt"><Icon name="flag" size={17} /></span>
          <label class="grow main" for="s-month">CP month</label>
          <select
            id="s-month" class="sel" value={month}
            onChange={(e) => change({ targetPct, day, month: (e.target as HTMLSelectElement).value })}
          >
            {MONTHS.map((m, i) => <option value={String(i + 1)} key={m}>{m}</option>)}
          </select>
        </div>
      </div>
      <ErrorNote text={error} />
      {saved && !error ? <div class="note ok">Saved.</div> : null}
      <div class="note">
        29 February is not allowed. Changing the day or month does not change the years count (first CP 2027 = 2 years).
      </div>
    </>
  );
}

interface Preview {
  name: string;
  backup: Backup;
  contributions: number;
  balances: number;
}

export function RestoreScreen({ ctx }: { ctx: Ctx }) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);

  async function pick(e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    setPreview(null);
    setError(null);
    if (!file) return;
    try {
      const text = await file.text();
      const p = parseBackup(text);
      setPreview({ name: file.name, backup: p.backup, contributions: p.counts.contributions, balances: p.counts.balances });
    } catch (err) {
      setError(errorText(err));
    }
    input.value = '';
  }

  async function doRestore() {
    if (!preview) return;
    setBusy(true);
    try {
      await applyRestore(ctx.db, preview.backup);
      await ctx.reload();
      navigate({ name: 'settings' });
    } catch (e) {
      setError(`Restore failed and nothing was changed. ${errorText(e)}`);
      setAsk(false);
      setBusy(false);
    }
  }

  return (
    <>
      <Nav left={{ label: 'Settings', href: '#/settings' }} title="Restore" large />
      <div class="note top">Choose a MoneyHub backup file. It is checked before anything changes.</div>
      <label class="btn tint filebtn">
        <Icon name="file" size={20} />Choose backup file
        <input type="file" accept="application/json,.json" onChange={pick} />
      </label>
      <ErrorNote text={error} />
      {preview ? (
        <>
          <h2>File check passed</h2>
          <div class="card">
            <div class="okhead">
              <span class="sq gsq bigsq"><Icon name="check" size={28} /></span>
            </div>
            <Kv label="File"><span class="brk">{preview.name}</span></Kv>
            <Kv label="Investments">{preview.contributions}</Kv>
            <Kv label="Balance entries">{preview.balances}</Kv>
            <Kv label="Settings">included</Kv>
          </div>
          <div class="note">Restore replaces all data on this device. It is all-or-nothing.</div>
          <button type="button" class="btn gap" onClick={() => setAsk(true)}><Icon name="download" size={20} />Restore</button>
        </>
      ) : null}
      {ask && preview ? (
        <Dialog
          title="Replace all data?"
          message={`Current data on this device (${ctx.ledger.contributions.length} investments, ${ctx.ledger.balances.length} balance entries) will be replaced by the file (${preview.contributions} investments, ${preview.balances} balance entries).`}
          confirmLabel="Replace" danger busy={busy}
          onCancel={() => setAsk(false)} onConfirm={doRestore}
        />
      ) : null}
    </>
  );
}
