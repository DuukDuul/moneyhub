import { useState } from 'preact/hooks';
import type { CheckpointDetails } from '../core/index.ts';
import { currentCost, latestBalance, listCheckpoints, profit } from '../core/index.ts';
import type { Ctx } from './ctx.ts';
import { ErrorNote, Kv, Nav, Progress } from './components.tsx';
import {
  clampPercent, displayDate, fitClass, formatMoney, formatPercent, formatSigned,
} from './format.ts';

const SOON: { name: string; color: string; icon: string }[] = [
  { name: 'Income & Expense', color: '#ff9500', icon: '⇄' },
  { name: 'Monthly Budget', color: '#af52de', icon: '▤' },
  { name: 'Bills', color: '#ff3b30', icon: '✉' },
  { name: 'Net Worth', color: '#5856d6', icon: '▲' },
  { name: 'Savings Goals', color: '#00c7be', icon: '⚑' },
];

export function Hub() {
  return (
    <>
      <div class="nav">
        <span class="sp" />
        <span class="t" />
        <a class="gear" href="#/settings" aria-label="Settings">{'⚙'}</a>
      </div>
      <h1 class="top">MoneyHub</h1>
      <div class="grid2">
        <a class="tile" href="#/investment">
          <div class="ic" style={{ background: '#34c759' }}>{'₿'}</div>
          <div><b>Investment</b><span class="sub">Active</span></div>
        </a>
        {SOON.map((s) => (
          <div class="tile off" key={s.name}>
            <div class="ic" style={{ background: s.color }}>{s.icon}</div>
            <div><b>{s.name}</b><span class="badge">Coming soon</span></div>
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
  return (
    <>
      <Nav left={{ label: 'Hub', href: '#/' }} title="Investment" />
      <div class="card">
        <div class="sub">Balance</div>
        <div class={`big ${bal ? fitClass(balText) : 'none'}`}>{balText}</div>
        <div class="sub gap">{bal ? `as of ${displayDate(bal.date)}` : 'Enter your total balance to see profit.'}</div>
        <Kv label="Profit">
          {p ? (
            <b class={p.profit > 0 ? 'pos' : p.profit < 0 ? 'neg' : ''}>
              {formatSigned(p.profit)} ({formatPercent(p.percent, true)})
            </b>
          ) : <span class="sub">No value</span>}
        </Kv>
        <Kv label="Cost">{formatMoney(cost)}</Kv>
        <a class="btn sec spaced" href="#/balance">Update balance</a>
      </div>
      <h2>Next check point</h2>
      {next ? (
        <a class="card block" href="#/checkpoints">
          <div class="kv first">
            <span>{displayDate(next.date)} &middot; {next.years} years</span>
            <span class="num"><b>{next.progressPercent === null ? 'No balance' : formatPercent(next.progressPercent)}</b></span>
          </div>
          <Progress percent={clampPercent(next.progressPercent)} />
          <div class="kv last"><span>Target</span><span class="num">{formatMoney(next.target)}</span></div>
        </a>
      ) : null}
      <div class="card flush">
        <a class="row" href="#/records"><span class="grow main">Records</span><span class="chev">{'›'}</span></a>
        <a class="row" href="#/checkpoints"><span class="grow main">Check points</span><span class="chev">{'›'}</span></a>
      </div>
      <a class="btn" href="#/add">Add investment</a>
    </>
  );
}

function FutureCard({ cp }: { cp: CheckpointDetails }) {
  const none = <span class="sub">No balance</span>;
  return (
    <div class="card">
      <div class="kv first"><b>{displayDate(cp.date)}</b><span class="tag">{cp.years} years</span></div>
      <Progress percent={clampPercent(cp.progressPercent)} />
      <Kv label="Progress">{cp.progressPercent === null ? none : <b>{formatPercent(cp.progressPercent)}</b>}</Kv>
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
      <Nav left={{ label: 'Back', href: '#/investment' }} title="Check points" />
      <ErrorNote text={error} />
      {list ? (
        <>
          <h2 class="first">Upcoming</h2>
          {list.future.map((cp) => <FutureCard cp={cp} key={cp.year} />)}
          <button type="button" class="btn sec" onClick={() => setCount(count + 5)}>Show more</button>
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
