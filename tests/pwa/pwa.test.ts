import { describe, expect, it, vi } from 'vitest';
import { cacheVersion, precacheList, renderSw } from '../../src/pwa/precache.ts';
import { createUpdateStore } from '../../src/pwa/update-state.ts';

describe('precacheList', () => {
  it('normalises, dedupes, sorts and drops sw.js and maps', () => {
    expect(precacheList(['./index.html', 'assets\\a.js', '/assets/a.js', 'sw.js', 'assets/a.js.map', '', 'icons/x.png']))
      .toEqual(['assets/a.js', 'icons/x.png', 'index.html']);
  });
});

describe('cacheVersion', () => {
  const base = [{ file: 'a.js', content: 'one' }, { file: 'b.css', content: 'two' }];
  it('is stable regardless of order', () => {
    expect(cacheVersion(base)).toBe(cacheVersion([...base].reverse()));
  });
  it('changes with content or names', () => {
    expect(cacheVersion(base)).not.toBe(cacheVersion([{ file: 'a.js', content: 'ONE' }, base[1]!]));
    expect(cacheVersion(base)).not.toBe(cacheVersion([{ file: 'c.js', content: 'one' }, base[1]!]));
  });
  it('does not confuse name/content boundaries', () => {
    expect(cacheVersion([{ file: 'ab', content: 'c' }])).not.toBe(cacheVersion([{ file: 'a', content: 'bc' }]));
  });
});

describe('renderSw', () => {
  it('fills placeholders with valid literals', () => {
    const out = renderSw('const V = __VERSION__; const F = __PRECACHE__;', ['b.js', 'a.js'], 'v1');
    expect(out).toBe('const V = "v1"; const F = ["a.js","b.js"];');
  });
  it('throws on a template without placeholders', () => {
    expect(() => renderSw('nothing', [], 'v')).toThrow();
  });
});

describe('update store', () => {
  it('starts hidden and never reloads on its own', () => {
    const s = createUpdateStore();
    expect(s.get()).toEqual({ waiting: false, applying: false });
    s.markWaiting();
    expect(s.get().waiting).toBe(true);
    expect(s.shouldReloadOnControllerChange()).toBe(false);
  });
  it('reloads only after the user taps Update', () => {
    const s = createUpdateStore();
    s.markWaiting();
    s.markApplying();
    expect(s.shouldReloadOnControllerChange()).toBe(true);
  });
  it('notifies subscribers only on change and supports unsubscribe', () => {
    const s = createUpdateStore();
    const f = vi.fn();
    const off = s.subscribe(f);
    s.markWaiting();
    s.markWaiting();
    expect(f).toHaveBeenCalledTimes(1);
    off();
    s.markApplying();
    expect(f).toHaveBeenCalledTimes(1);
  });
});
