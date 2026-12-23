import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    sourcemap: true,
  },
  test: {
    // Whole colony months run in one test: 2-5 s here on a noisy machine, over Vitest's 5 s default now and then.
    testTimeout: 20000,
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
