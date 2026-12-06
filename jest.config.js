/** @type {import('jest').Config} */
const config = {
  // Keep in sync with the Jest override in eslint.config.mjs.
  testMatch: ['<rootDir>/src/__tests__/**/*-tests.ts'],
  extensionsToTreatAsEsm: ['.ts'],
  transform: {
    '^.+\\.ts$': ['ts-jest', { useESM: true }],
  },
  moduleNameMapper: {
    '^(\\.{1,2}/.*)\\.js$': '$1',
  },
  verbose: true,
  testEnvironment: 'node',
  coverageDirectory: './coverage',
  coverageProvider: 'v8',
  coverageReporters: ['lcov', 'text', 'html', 'json', 'cobertura', 'clover'],
  collectCoverageFrom: ['src/**/*.ts'],
  coveragePathIgnorePatterns: ['/node_modules/', 'src/__tests__/', 'src/types.ts'],
  coverageThreshold: {
    global: {
      statements: 75,
      branches: 53,
      functions: 63,
      lines: 75,
    },
  },
};

export default config;
