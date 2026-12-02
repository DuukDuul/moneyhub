import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { Ledger } from './core/index.ts';
import { openDb } from './data/db.ts';
import { loadLedger } from './data/store.ts';
import './ui/styles.css';
import type { Ctx } from './ui/ctx.ts';
import { errorText } from './ui/ctx.ts';
import { todayLocal } from './ui/format.ts';
import { parseRoute, routeDepth } from './ui/route.ts';
import type { Route } from './ui/route.ts';
import { BalanceScreen, ConfirmPlanned, ContributionForm, Records } from './ui/screens-edit.tsx';
import { RestoreScreen, SettingsScreen } from './ui/screens-settings.tsx';
import { UpdateBanner } from './ui/update-banner.tsx';
import { Checkpoints, Hub, Investment } from './ui/screens-view.tsx';

type Loaded = { db: IDBDatabase; ledger: Ledger };

function Screen({ route, ctx }: { route: Route; ctx: Ctx }) {
  switch (route.name) {
    case 'hub': return <Hub />;
    case 'investment': return <Investment ctx={ctx} />;
    case 'records': return <Records ctx={ctx} />;
    case 'checkpoints': return <Checkpoints ctx={ctx} />;
    case 'add': return <ContributionForm ctx={ctx} from={route.from} />;
    case 'edit': return <ContributionForm ctx={ctx} id={route.id} key={route.id} />;
    case 'confirm': return <ConfirmPlanned ctx={ctx} id={route.id} key={route.id} />;
    case 'balance': return <BalanceScreen ctx={ctx} />;
    case 'settings': return <SettingsScreen ctx={ctx} />;
    case 'restore': return <RestoreScreen ctx={ctx} />;
  }
}

export function App() {
  const [route, setRoute] = useState<Route>(() => parseRoute(location.hash));
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [today, setToday] = useState(() => todayLocal());
  const [slide, setSlide] = useState<{ dir: 'push' | 'pop' | null; n: number }>({ dir: null, n: 0 });
  const depth = useRef(routeDepth(route));

  useEffect(() => {
    const onHash = () => {
      const next = parseRoute(location.hash);
      const d = routeDepth(next);
      const dir = d < depth.current ? 'pop' : 'push';
      depth.current = d;
      setRoute(next);
      setSlide((s) => ({ dir, n: s.n + 1 }));
      window.scrollTo(0, 0);
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') setToday(todayLocal());
    };
    window.addEventListener('hashchange', onHash);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('hashchange', onHash);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const db = await openDb();
        const ledger = await loadLedger(db);
        if (!cancelled) setLoaded({ db, ledger });
        void navigator.storage?.persist?.();
      } catch (e) {
        if (!cancelled) setFailure(errorText(e));
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const db = loaded?.db;
  const reload = useCallback(async () => {
    if (!db) return;
    const ledger = await loadLedger(db);
    setToday(todayLocal());
    setLoaded({ db, ledger });
  }, [db]);

  if (failure) {
    return <main class="page"><div class="err">Could not open storage on this device. {failure}</div></main>;
  }
  if (!loaded) return <main class="page"><div class="note">Loading...</div></main>;
  const ctx: Ctx = { db: loaded.db, ledger: loaded.ledger, today, reload };
  return <><main class={slide.dir ? `page ${slide.dir}` : 'page'} key={slide.n}><Screen route={route} ctx={ctx} /></main><UpdateBanner /></>;
}
