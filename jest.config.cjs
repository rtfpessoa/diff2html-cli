/** @type {import('jest').Config} */
module.exports = {
  // Keep in sync with the Jest override in eslint.config.mjs.
  testMatch: ['**/__tests__/**/*.[jt]s?(x)', '**/?(*.)+(spec|test).[tj]s?(x)'],
  transform: { '^.+\\.tsx?$': 'ts-jest' },
  moduleNameMapper: {
    '^(\\.{1,2}/.*)\\.js$': '$1',
  },
  verbose: true,
  testEnvironment: 'node',
  coverageDirectory: './coverage',
  coverageProvider: 'v8',
  coverageReporters: ['lcov', 'text', 'html', 'json', 'cobertura', 'clover'],
  collectCoverageFrom: ['src/**/*.ts'],
  coveragePathIgnorePatterns: ['/node_modules/', 'src/__tests__/'],
  coverageThreshold: {
    global: {
      statements: 75,
      branches: 53,
      functions: 63,
      lines: 75,
    },
  },
};
