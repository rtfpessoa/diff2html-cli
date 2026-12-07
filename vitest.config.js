import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Keep in sync with the test override in eslint.config.mjs.
    include: ['src/__tests__/**/*-tests.ts'],
    environment: 'node',
    // tree gives Jest-style nested output; keep the annotations Vitest adds by default in GitHub Actions.
    reporters: ['tree', ...(process.env.GITHUB_ACTIONS === 'true' ? ['github-actions'] : [])],
    coverage: {
      provider: 'v8',
      reportsDirectory: './coverage',
      reporter: ['lcov', 'text', 'html', 'json', 'cobertura', 'clover'],
      include: ['src/**/*.ts'],
      exclude: ['src/__tests__/**', 'src/types.ts'],
      thresholds: { statements: 97, branches: 90, functions: 95, lines: 97 },
    },
  },
});
