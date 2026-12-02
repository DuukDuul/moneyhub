import { useState } from 'preact/hooks';
import type { CheckpointDetails } from '../core/index.ts';
import { currentCost, latestBalance, listCheckpoints, profit } from '../core/index.ts';
import type { Ctx } from './ctx.ts';
import { ErrorNote, Kv, Nav, Progress } from './components.tsx';
import { Icon } from './icons.tsx';
import type { IconName } from './icons.tsx';
import {
  clampPercent, displayDate, fitClass, formatMoney, formatPercent, formatSigned,
} from './format.ts';

const SOON: { name: string; icon: IconName }[] = [
  { name: 'Income & Expense', icon: 'swap' },
  { name: 'Monthly Budget', icon: 'pie' },
  { name: 'Bills', icon: 'bill' },
  { name: 'Net Worth', icon: 'layers' },
  { name: 'Savings Goals', icon: 'target' },
];

export function Hub() {
  return (
    <>
      <div class="nav">
        <div class="nl" />
        <div class="nt" />
        <div class="nr">
          <a class="nbi" href="#/settings" aria-label="Settings"><Icon name="gear" size={24} /></a>
        </div>
      </div>
      <h1 class="lt">MoneyHub</h1>
      <a class="feat" href="#/investment">
        <span class="sq acc"><Icon name="chart" size={24} /></span>
        <span class="ft"><b>Investment</b><span class="sub">Active</span></span>
        <Icon name="chev" size={18} class="chev" />
      </a>
      <h2>Coming soon</h2>
      <div class="grid2">
        {SOON.map((s) => (
          <div class="tile" key={s.name}>
            <span class="sq mute"><Icon name={s.icon} /></span>
            <b>{s.name}</b>
          </div>
        ))}
      </div>
    </>
  );
}

export function Investment({ ctx }: { ctx: Ctx }) {
  const { ledger, today } = ctx;
  const cost = currentCost(ledger.contributions, today);
  const bal = latestBalance(ledger.balances);
  const p = profit(bal, cost);
  const next = listCheckpoints(ledger, today, 1).future[0];
  const balText = bal ? formatMoney(bal.amount) : 'No balance';
  const dot = balText.lastIndexOf('.');
  const chipClass = !p || p.profit === 0 ? 'mute' : p.profit > 0 ? 'pos' : 'neg';
  return (
    <>
      <Nav left={{ label: 'Hub', href: '#/' }} title="Investment" />
      <div class="hero">
        <div class="lbl">Balance</div>
        {bal ? (
          <div class={`huge num ${fitClass(balText)}`}>{balText.slice(0, dot)}<small>{balText.slice(dot)}</small></div>
        ) : <div class="huge num none">{balText}</div>}
        {p ? (
          <span class={`chip ${chipClass} num`}>
            {p.profit !== 0 ? <Icon name={p.profit > 0 ? 'up' : 'down'} size={15} /> : null}
            {formatSigned(p.profit)} ({formatPercent(p.percent, true)})
          </span>
        ) : <span class="chip mute">No value</span>}
        <div class="asof">{bal ? `as of ${displayDate(bal.date)}` : 'Enter your total balance to see profit.'}</div>
      </div>
      <div class="card">
        <Kv label="Cost">{formatMoney(cost)}</Kv>
        <a class="btn tint" href="#/balance"><Icon name="refresh" size={20} />Update balance</a>
      </div>
      <h2>Next check point</h2>
      {next ? (
        <a class="card block" href="#/checkpoints">
          <div class="kv first">
            <span>{displayDate(next.date)} &middot; {next.years} years</span>
            <span class="tag">Target {formatMoney(next.target)}</span>
          </div>
          <div class="pct num">{next.progressPercent === null ? 'No balance' : formatPercent(next.progressPercent)}</div>
          <Progress percent={clampPercent(next.progressPercent)} />
        </a>
      ) : null}
      <div class="list">
        <a class="row" href="#/records">
          <span class="sq sm tnt"><Icon name="list" size={17} /></span><span class="grow main">Records</span>
          <Icon name="chev" size={18} class="chev" />
        </a>
        <a class="row" href="#/checkpoints">
          <span class="sq sm tnt"><Icon name="flag" size={17} /></span><span class="grow main">Check points</span>
          <Icon name="chev" size={18} class="chev" />
        </a>
      </div>
      <a class="btn" href="#/add"><Icon name="plus" size={20} />Add investment</a>
    </>
  );
}

function FutureCard({ cp }: { cp: CheckpointDetails }) {
  const none = <span class="sub">No balance</span>;
  return (
    <div class="card">
      <div class="kv first"><b>{displayDate(cp.date)}</b><span class="tag">{cp.years} years</span></div>
      <div class="pct num">{cp.progressPercent === null ? none : formatPercent(cp.progressPercent)}</div>
      <Progress percent={clampPercent(cp.progressPercent)} />
      <Kv label="Target">{formatMoney(cp.target)}</Kv>
      <Kv label="Cost (incl. planned)">{formatMoney(cp.cost)}</Kv>
      <Kv label="Shortfall">{cp.shortfall === null ? none : <span class={cp.shortfall > 0 ? 'neg' : 'pos'}>{formatMoney(cp.shortfall)}</span>}</Kv>
      <Kv label="Planned deposits left">{formatMoney(cp.plannedRemaining ?? 0)}</Kv>
      <Kv label="Growth still needed">{cp.growthNeeded === null ? none : <b>{formatMoney(cp.growthNeeded)}</b>}</Kv>
    </div>
  );
}

function ReachedCard({ cp }: { cp: CheckpointDetails }) {
  const b = cp.balance;
  return (
    <div class="card">
      <div class="kv first"><b>{displayDate(cp.date)}</b><span class="tag">{cp.years} years</span></div>
      <Kv label="Target">{formatMoney(cp.target)}</Kv>
      <Kv label="Cost (invested only)">{formatMoney(cp.cost)}</Kv>
      <Kv label={b ? `Balance (${displayDate(b.date)})` : 'Balance at CP'}>
        {b ? formatMoney(b.amount) : <b class="sub">No balance</b>}
      </Kv>
      {b ? (
        <Kv label="Result">
          <b class={cp.met ? 'pos' : 'neg'}>
            {cp.met
              ? `${formatSigned(b.amount - cp.target)} above target`
              : `${formatMoney(cp.target - b.amount)} below target`}
          </b>
        </Kv>
      ) : null}
    </div>
  );
}

export function Checkpoints({ ctx }: { ctx: Ctx }) {
  const [count, setCount] = useState(5);
  let list;
  let error: string | null = null;
  try {
    list = listCheckpoints(ctx.ledger, ctx.today, count);
  } catch (e) {
    error = e instanceof Error ? e.message : 'Could not calculate check points.';
  }
  return (
    <>
      <Nav left={{ label: 'Back', href: '#/investment' }} title="Check points" large />
      <ErrorNote text={error} />
      {list ? (
        <>
          <h2 class="first">Upcoming</h2>
          {list.future.map((cp) => <FutureCard cp={cp} key={cp.year} />)}
          <button type="button" class="btn tint" onClick={() => setCount(count + 5)}>Show more</button>
          {list.reached.length > 0 ? (
            <>
              <h2>Reached</h2>
              {list.reached.map((cp) => <ReachedCard cp={cp} key={cp.year} />)}
            </>
          ) : null}
        </>
      ) : null}
    </>
  );
}
