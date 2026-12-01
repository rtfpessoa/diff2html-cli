import type { JestConfigWithTsJest } from 'ts-jest';

const jestConfig: JestConfigWithTsJest = {
  preset: 'ts-jest',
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

export default jestConfig;
