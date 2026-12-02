export type Route =
  | { name: 'hub' }
  | { name: 'investment' }
  | { name: 'records' }
  | { name: 'checkpoints' }
  | { name: 'add'; from?: 'records' }
  | { name: 'edit'; id: string }
  | { name: 'confirm'; id: string }
  | { name: 'balance' }
  | { name: 'settings' }
  | { name: 'restore' };

/** Hash such as "#/records" or "#/edit/abc" to a route. Unknown hashes go to the hub. */
export function parseRoute(hash: string): Route {
  const [path, query = ''] = hash.replace(/^#/, '').split('?');
  const parts = path.split('/').filter((p) => p !== '');
  const [a, b] = parts;
  if (parts.length === 0) return { name: 'hub' };
  if (parts.length === 1) {
    switch (a) {
      case 'investment': return { name: 'investment' };
      case 'records': return { name: 'records' };
      case 'checkpoints': return { name: 'checkpoints' };
      case 'balance': return { name: 'balance' };
      case 'settings': return { name: 'settings' };
      case 'restore': return { name: 'restore' };
      case 'add': return new URLSearchParams(query).get('from') === 'records'
        ? { name: 'add', from: 'records' } : { name: 'add' };
      default: return { name: 'hub' };
    }
  }
  if (parts.length === 2 && (a === 'edit' || a === 'confirm')) {
    let id: string;
    try {
      id = decodeURIComponent(b);
    } catch {
      return { name: 'hub' };
    }
    return a === 'edit' ? { name: 'edit', id } : { name: 'confirm', id };
  }
  return { name: 'hub' };
}

export function routeToHash(r: Route): string {
  switch (r.name) {
    case 'hub': return '#/';
    case 'add': return r.from ? '#/add?from=records' : '#/add';
    case 'edit': return `#/edit/${encodeURIComponent(r.id)}`;
    case 'confirm': return `#/confirm/${encodeURIComponent(r.id)}`;
    default: return `#/${r.name}`;
  }
}

/** How deep a screen sits in the navigation tree (hub = 0). Used to pick the slide direction. */
export function routeDepth(r: Route): number {
  switch (r.name) {
    case 'hub': return 0;
    case 'investment': case 'settings': return 1;
    case 'records': case 'checkpoints': case 'balance': case 'restore': return 2;
    case 'add': return r.from === 'records' ? 3 : 2;
    case 'edit': case 'confirm': return 3;
  }
}
