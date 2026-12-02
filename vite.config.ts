import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';
import { swPlugin } from './scripts/sw-plugin.ts';

export default defineConfig({
  base: './',
  plugins: [preact(), swPlugin()],
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
