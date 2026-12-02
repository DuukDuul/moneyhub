import type { ComponentChildren } from 'preact';
import { bumpAmount } from './format.ts';

export function Nav(props: {
  left?: { label: string; href: string };
  title: string;
  right?: { label: string; href?: string; onClick?: () => void; disabled?: boolean };
}) {
  const { left, right } = props;
  return (
    <div class="nav">
      {left ? <a class="navlink" href={left.href}>{'‹'} {left.label}</a> : <span class="sp" />}
      <span class="t">{props.title}</span>
      {right ? (
        right.href
          ? <a class="navlink end" href={right.href}>{right.label}</a>
          : <button class="navlink end" type="button" disabled={right.disabled} onClick={right.onClick}>{right.label}</button>
      ) : <span class="sp" />}
    </div>
  );
}

export function Dialog(props: {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div class="overlay" role="dialog" aria-modal="true">
      <div class="dlg">
        <h3>{props.title}</h3>
        <p>{props.message}</p>
        <div class="b">
          <button type="button" onClick={props.onCancel} disabled={props.busy}>Cancel</button>
          <button type="button" class={props.danger ? 'r' : ''} onClick={props.onConfirm} disabled={props.busy}>
            {props.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function Kv(props: { label: string; children: ComponentChildren }) {
  return <div class="kv"><span>{props.label}</span><span class="num">{props.children}</span></div>;
}

export function ErrorNote(props: { text: string | null }) {
  return props.text ? <div class="err" role="alert">{props.text}</div> : null;
}

export function Progress(props: { percent: number }) {
  return <div class="prog"><i style={{ width: `${props.percent}%` }} /></div>;
}

const QUICK = [1000, 5000, 10000];

export function AmountField(props: { label: string; value: string; onChange: (v: string) => void; quick?: boolean }) {
  return (
    <div class="field">
      <label class="f">{props.label}</label>
      <input
        class="input" inputMode="decimal" value={props.value} autoComplete="off"
        onInput={(e) => props.onChange((e.target as HTMLInputElement).value)}
      />
      {props.quick ? (
        <>
          <div class="quick">
            {QUICK.map((q) => (
              <button type="button" key={q} onClick={() => props.onChange(bumpAmount(props.value, q))}>
                +{q.toLocaleString('en-US')}
              </button>
            ))}
          </div>
          <div class="note inline">
            Each tap adds to the amount.{' '}
            <button type="button" class="link" onClick={() => props.onChange('0.00')}>Clear</button>
          </div>
        </>
      ) : null}
    </div>
  );
}

export function DateField(props: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div class="field">
      <label class="f">{props.label}</label>
      <input
        class="input" inputMode="numeric" placeholder="dd/mm/yyyy" value={props.value} autoComplete="off"
        onInput={(e) => props.onChange((e.target as HTMLInputElement).value)}
      />
    </div>
  );
}
