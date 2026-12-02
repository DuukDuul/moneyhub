import type { ComponentChildren } from 'preact';
import { bumpAmount } from './format.ts';
import { Icon } from './icons.tsx';
import type { IconName } from './icons.tsx';

type NavRight = { label: string; href?: string; onClick?: () => void; disabled?: boolean; icon?: IconName };

export function Nav(props: {
  left?: { label: string; href: string };
  title: string;
  /** Show the title as a large heading under the bar (list-style screens). */
  large?: boolean;
  right?: NavRight;
}) {
  const { left, right } = props;
  let r = null;
  if (right) {
    if (right.icon) {
      r = right.href
        ? <a class="nbi" href={right.href} aria-label={right.label}><Icon name={right.icon} size={24} /></a>
        : <button class="nbi" type="button" aria-label={right.label} disabled={right.disabled} onClick={right.onClick}><Icon name={right.icon} size={24} /></button>;
    } else {
      r = right.href
        ? <a class="nb b" href={right.href}>{right.label}</a>
        : <button class="nb b" type="button" disabled={right.disabled} onClick={right.onClick}>{right.label}</button>;
    }
  }
  return (
    <>
      <div class="nav">
        <div class="nl">
          {left ? <a class="nb" href={left.href}><Icon name="back" /><span>{left.label}</span></a> : null}
        </div>
        <div class="nt">{props.large ? '' : props.title}</div>
        <div class="nr">{r}</div>
      </div>
      {props.large ? <h1 class="lt">{props.title}</h1> : null}
    </>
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

/** Round icon-only action (edit or delete). */
export function IconButton(props: {
  icon: IconName; label: string; danger?: boolean; href?: string; onClick?: () => void;
}) {
  const cls = props.danger ? 'ib d' : 'ib';
  return props.href
    ? <a class={cls} href={props.href} aria-label={props.label}><Icon name={props.icon} size={17} /></a>
    : <button type="button" class={cls} aria-label={props.label} onClick={props.onClick}><Icon name={props.icon} size={17} /></button>;
}

const QUICK = [1000, 5000, 10000];

export function AmountField(props: { label: string; value: string; onChange: (v: string) => void; quick?: boolean }) {
  return (
    <div class="field">
      <div class="amt">
        <label class="lbl" for="amount-in">{props.label}</label>
        <input
          id="amount-in" class="bigin num" inputMode="decimal" value={props.value} autoComplete="off"
          onInput={(e) => props.onChange((e.target as HTMLInputElement).value)}
        />
      </div>
      {props.quick ? (
        <>
          <div class="quick">
            {QUICK.map((q) => (
              <button type="button" key={q} onClick={() => props.onChange(bumpAmount(props.value, q))}>
                +{q.toLocaleString('en-US')}
              </button>
            ))}
          </div>
          <div class="note c">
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
    <div class="list">
      <label class="row">
        <span class="sq sm tnt"><Icon name="cal" size={17} /></span>
        <span class="grow main">{props.label}</span>
        <input
          class="rin" inputMode="numeric" placeholder="dd/mm/yyyy" value={props.value} autoComplete="off"
          onInput={(e) => props.onChange((e.target as HTMLInputElement).value)}
        />
      </label>
    </div>
  );
}
