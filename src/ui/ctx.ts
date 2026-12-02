import type { Ledger } from '../core/index.ts';
import type { Route } from './route.ts';
import { routeToHash } from './route.ts';

export interface Ctx {
  db: IDBDatabase;
  ledger: Ledger;
  /** local calendar date YYYY-MM-DD */
  today: string;
  reload: () => Promise<void>;
}

export function navigate(r: Route): void {
  location.hash = routeToHash(r);
}

export function errorText(e: unknown): string {
  return e instanceof Error ? e.message : 'Something went wrong.';
}
