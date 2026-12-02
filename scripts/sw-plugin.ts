import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { Plugin } from 'vite';
import { cacheVersion, precacheList, renderSw } from '../src/pwa/precache.ts';

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name)],
  );
}

/** After the build, writes dist/sw.js with the list of every built file and a content-based version. */
export function swPlugin(): Plugin {
  let outDir = 'dist';
  let root = process.cwd();
  return {
    name: 'moneyhub-sw',
    apply: 'build',
    configResolved(c) {
      outDir = join(c.root, c.build.outDir);
      root = c.root;
    },
    closeBundle() {
      const files = precacheList(walk(outDir).map((f) => relative(outDir, f)));
      const entries = files.map((file) => ({ file, content: readFileSync(join(outDir, file)) }));
      const template = readFileSync(join(root, 'src/pwa/sw.template.js'), 'utf8');
      writeFileSync(join(outDir, 'sw.js'), renderSw(template, files, cacheVersion(entries)));
    },
  };
}
