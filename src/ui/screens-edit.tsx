import { useState } from 'preact/hooks';
import type { Balance, Contribution, ContributionStatus } from '../core/index.ts';
import { latestBalance } from '../core/index.ts';
import {
  addBalance, addContribution, confirmContribution, deleteBalance, deleteContribution,
  updateBalance, updateContribution,
} from '../data/store.ts';
import { AmountField, DateField, Dialog, ErrorNote, IconButton, Nav } from './components.tsx';
import { Icon } from './icons.tsx';
import type { Ctx } from './ctx.ts';
import { errorText, navigate } from './ctx.ts';
import {
  parseBalanceForm, parseConfirmForm, parseContributionForm,
} from './forms.ts';
import { displayDate, formatAmountInput, formatMoney } from './format.ts';
import { investedRows, plannedRows } from './records.ts';

function NotFound({ back }: { back: string }) {
  return (
    <>
      <Nav left={{ label: 'Back', href: back }} title="Not found" />
      <div class="note">This record no longer exists.</div>
    </>
  );
}

export function Records({ ctx }: { ctx: Ctx }) {
  const [del, setDel] = useState<Contribution | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const planned = plannedRows(ctx.ledger.contributions, ctx.today);
  const invested = investedRows(ctx.ledger.contributions);

  async function doDelete() {
    if (!del) return;
    setBusy(true);
    try {
      await deleteContribution(ctx.db, del.id);
      await ctx.reload();
      setDel(null);
    } catch (e) {
      setError(errorText(e));
      setDel(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Nav left={{ label: 'Back', href: '#/investment' }} title="Records" large right={{ label: 'Add', href: '#/add?from=records', icon: 'plus' }} />
      <ErrorNote text={error} />
      <h2 class="first">Planned</h2>
      {planned.length === 0 ? <div class="note">No planned items.</div> : (
        <div class="list">
          {planned.map(({ item, overdue }) => (
            <div class="row" key={item.id}>
              <span class="sq sm wsq"><Icon name="clock" size={17} /></span>
              <div class="grow">
                <div class="main num">{formatMoney(item.amount)}</div>
                <div class="sub">{displayDate(item.date)}{overdue ? <> &middot; <span class="warn">Overdue</span></> : null}</div>
                <div class="acts">
                  <a class="pill" href={`#/confirm/${encodeURIComponent(item.id)}`}><Icon name="check" size={16} />Confirm</a>
                  <IconButton icon="pencil" label="Edit" href={`#/edit/${encodeURIComponent(item.id)}`} />
                  <IconButton icon="trash" label="Delete" danger onClick={() => setDel(item)} />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      <h2>Invested</h2>
      {invested.length === 0 ? <div class="note">No invested records yet.</div> : (
        <div class="list">
          {invested.map(({ item, cumulative }) => (
            <div class="row" key={item.id}>
              <span class="sq sm gsq"><Icon name="check" size={17} /></span>
              <div class="grow">
                <div class="main num">{formatMoney(item.amount)}</div>
                <div class="sub">{displayDate(item.date)} &middot; Cost to date {formatMoney(cumulative)}</div>
              </div>
              <IconButton icon="pencil" label="Edit" href={`#/edit/${encodeURIComponent(item.id)}`} />
              <IconButton icon="trash" label="Delete" danger onClick={() => setDel(item)} />
            </div>
          ))}
        </div>
      )}
      {del ? (
        <Dialog
          title="Delete this record?"
          message={`${formatMoney(del.amount)} on ${displayDate(del.date)} will be removed${del.status === 'invested' ? ' and cost will be recalculated' : ''}.`}
          confirmLabel="Delete" danger busy={busy}
          onCancel={() => setDel(null)} onConfirm={doDelete}
        />
      ) : null}
    </>
  );
}

export function ContributionForm({ ctx, id, from }: { ctx: Ctx; id?: string; from?: 'records' }) {
  const existing = id ? ctx.ledger.contributions.find((c) => c.id === id) : undefined;
  const [amount, setAmount] = useState(existing ? formatAmountInput(existing.amount) : '0.00');
  const [date, setDate] = useState(existing ? displayDate(existing.date) : displayDate(ctx.today));
  const [status, setStatus] = useState<ContributionStatus>(existing ? existing.status : 'invested');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const back = id || from === 'records' ? '#/records' : '#/investment';
  if (id && !existing) return <NotFound back="#/records" />;

  async function save() {
    const r = parseContributionForm({ amount, date, status }, ctx.today);
    if (!r.ok) { setError(r.error); return; }
    setBusy(true);
    try {
      if (existing) await updateContribution(ctx.db, { id: existing.id, ...r.value }, ctx.today);
      else await addContribution(ctx.db, r.value, ctx.today);
      await ctx.reload();
      location.hash = back;
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  async function doDelete() {
    if (!existing) return;
    setBusy(true);
    try {
      await deleteContribution(ctx.db, existing.id);
      await ctx.reload();
      location.hash = '#/records';
    } catch (e) {
      setError(errorText(e));
      setConfirmDel(false);
      setBusy(false);
    }
  }

  return (
    <>
      <Nav
        left={{ label: 'Cancel', href: back }}
        title={existing ? 'Edit investment' : 'Add investment'}
        right={{ label: 'Save', onClick: save, disabled: busy }}
      />
      <AmountField label="Amount (THB)" value={amount} onChange={setAmount} quick />
      <DateField label="Date" value={date} onChange={setDate} />
      <h2>Status</h2>
      <div class="seg2">
        <button type="button" class={status === 'invested' ? 'on' : ''} onClick={() => setStatus('invested')}>Invested</button>
        <button type="button" class={status === 'planned' ? 'on' : ''} onClick={() => setStatus('planned')}>Planned</button>
      </div>
      <div class="note">Invested cannot be dated in the future.</div>
      <ErrorNote text={error} />
      {existing ? <button type="button" class="btn danger gap" onClick={() => setConfirmDel(true)}><Icon name="trash" size={20} />Delete record</button> : null}
      {confirmDel && existing ? (
        <Dialog
          title="Delete this record?"
          message={`${formatMoney(existing.amount)} on ${displayDate(existing.date)} will be removed.`}
          confirmLabel="Delete" danger busy={busy}
          onCancel={() => setConfirmDel(false)} onConfirm={doDelete}
        />
      ) : null}
    </>
  );
}

export function ConfirmPlanned({ ctx, id }: { ctx: Ctx; id: string }) {
  const plan = ctx.ledger.contributions.find((c) => c.id === id && c.status === 'planned');
  const [amount, setAmount] = useState(plan ? formatAmountInput(plan.amount) : '0.00');
  const [date, setDate] = useState(displayDate(ctx.today));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!plan) return <NotFound back="#/records" />;

  async function confirm() {
    const r = parseConfirmForm({ amount, date }, ctx.today);
    if (!r.ok) { setError(r.error); return; }
    setBusy(true);
    try {
      await confirmContribution(ctx.db, id, r.value.amount, r.value.date, ctx.today);
      await ctx.reload();
      location.hash = '#/records';
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  return (
    <>
      <Nav left={{ label: 'Cancel', href: '#/records' }} title="Confirm planned" />
      <div class="note c top">
        Planned {displayDate(plan.date)} &middot; {formatMoney(plan.amount)}. Adjust the amount or date before confirming.
      </div>
      <AmountField label="Amount (THB)" value={amount} onChange={setAmount} quick />
      <DateField label="Date" value={date} onChange={setDate} />
      <ErrorNote text={error} />
      <button type="button" class="btn" disabled={busy} onClick={confirm}><Icon name="check" size={20} />Confirm as invested</button>
      <div class="note c">It counts toward cost only after you confirm.</div>
    </>
  );
}

function sortedBalances(all: Balance[]): Balance[] {
  return all.slice().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.seq - a.seq));
}

export function BalanceScreen({ ctx }: { ctx: Ctx }) {
  const [editing, setEditing] = useState<Balance | null>(null);
  const latest = latestBalance(ctx.ledger.balances);
  const [amount, setAmount] = useState(latest ? formatAmountInput(latest.amount) : '');
  const [date, setDate] = useState(displayDate(ctx.today));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState<Balance | null>(null);
  const history = sortedBalances(ctx.ledger.balances);
  function startEdit(b: Balance) {
    setEditing(b);
    setAmount(formatAmountInput(b.amount));
    setDate(displayDate(b.date));
    setError(null);
    window.scrollTo(0, 0);
  }

  function stopEdit() {
    setEditing(null);
    setAmount('');
    setDate(displayDate(ctx.today));
    setError(null);
  }

  async function save() {
    const r = parseBalanceForm({ amount, date }, ctx.today);
    if (!r.ok) { setError(r.error); return; }
    setBusy(true);
    try {
      if (editing) {
        await updateBalance(ctx.db, { id: editing.id, seq: editing.seq, ...r.value }, ctx.today);
        await ctx.reload();
        stopEdit();
      } else {
        await addBalance(ctx.db, r.value, ctx.today);
        await ctx.reload();
        navigate({ name: 'investment' });
      }
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function doDelete() {
    if (!del) return;
    setBusy(true);
    try {
      await deleteBalance(ctx.db, del.id);
      if (editing && editing.id === del.id) stopEdit();
      await ctx.reload();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setDel(null);
      setBusy(false);
    }
  }

  return (
    <>
      <Nav left={{ label: 'Back', href: '#/investment' }} title={editing ? 'Edit balance' : 'Update balance'} />
      <AmountField label="Total balance (THB)" value={amount} onChange={setAmount} />
      <DateField label="Date (not in the future)" value={date} onChange={setDate} />
      <ErrorNote text={error} />
      <button type="button" class="btn" disabled={busy} onClick={save}><Icon name="check" size={20} />{editing ? 'Save changes' : 'Save balance'}</button>
      {editing ? <button type="button" class="btn tint" onClick={stopEdit}>Cancel edit</button> : null}
      <h2>History</h2>
      {history.length === 0 ? <div class="note">No balance entries yet.</div> : (
        <div class="list">
          {history.map((b) => (
            <div class="row" key={b.id}>
              <span class="sq sm tnt"><Icon name="chart" size={17} /></span>
              <div class="grow">
                <div class="main num">{formatMoney(b.amount)}</div>
                <div class="sub">{displayDate(b.date)}{latest && latest.id === b.id ? ' · Latest' : ''}</div>
              </div>
              <IconButton icon="pencil" label="Edit" onClick={() => startEdit(b)} />
              <IconButton icon="trash" label="Delete" danger onClick={() => setDel(b)} />
            </div>
          ))}
        </div>
      )}
      {del ? (
        <Dialog
          title="Delete this balance?"
          message={`${formatMoney(del.amount)} on ${displayDate(del.date)} will be removed.${latest && latest.id === del.id ? ' The previous entry becomes the latest balance.' : ''}`}
          confirmLabel="Delete" danger busy={busy}
          onCancel={() => setDel(null)} onConfirm={doDelete}
        />
      ) : null}
    </>
  );
}
