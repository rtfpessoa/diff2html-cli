import { fileURLToPath } from 'node:url';

import js from '@eslint/js';
import json from '@eslint/json';
import { defineConfig, globalIgnores, includeIgnoreFile } from 'eslint/config';
import prettier from 'eslint-config-prettier/flat';
import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript';
import importX from 'eslint-plugin-import-x';
import vitest from '@vitest/eslint-plugin';
import node from 'eslint-plugin-n';
import optimizeRegex from 'eslint-plugin-optimize-regex';
import promise from 'eslint-plugin-promise';
import sonarjs from 'eslint-plugin-sonarjs';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const projectFile = name => fileURLToPath(new URL(name, import.meta.url));

export default defineConfig([
  includeIgnoreFile(projectFile('.gitignore')),
  globalIgnores(['build/', 'coverage/', 'package-lock.json']),
  {
    files: ['**/*.{js,cjs,mjs,ts}'],
    extends: [
      js.configs.recommended,
      importX.flatConfigs.errors,
      importX.flatConfigs.warnings,
      node.configs['flat/recommended-module'],
      promise.configs['flat/recommended'],
      sonarjs.configs.recommended,
    ],
    languageOptions: { globals: { ...globals.node } },
    plugins: { 'optimize-regex': optimizeRegex },
    rules: {
      'import-x/no-unresolved': 'error',
      // import-x resolves both TypeScript sources and their `.js` output specifiers.
      'n/no-missing-import': 'off',
      'n/no-unpublished-bin': 'error',
      'optimize-regex/optimize-regex': 'error',
      // Too verbose
      'sonarjs/no-duplicate-string': 'off',
      'sonarjs/cognitive-complexity': 'off',
    },
    settings: {
      'import-x/resolver-next': [
        createTypeScriptImportResolver({ project: projectFile('tsconfig.json'), alwaysTryTypes: true }),
      ],
    },
  },
  {
    files: ['**/*.cjs'],
    languageOptions: { sourceType: 'commonjs' },
  },
  {
    // The launcher imports the compiled entry point, which only exists after a build.
    files: ['bin/diff2html.js'],
    rules: { 'import-x/no-unresolved': ['error', { ignore: ['^\\.\\./lib/main\\.js$'] }] },
  },
  {
    files: ['**/*.ts'],
    extends: [tseslint.configs.recommended, importX.flatConfigs.typescript],
  },
  {
    // Keep in sync with include in vitest.config.js.
    files: ['src/__tests__/**/*.ts'],
    extends: [vitest.configs.recommended],
    rules: {
      'vitest/no-standalone-expect': ['error', { additionalTestBlockFunctions: ['linuxTest'] }],
      'vitest/no-alias-methods': 'error',
      'vitest/no-test-prefixes': 'error',
      'vitest/prefer-to-be': 'error',
      'vitest/prefer-to-contain': 'error',
      'vitest/prefer-to-have-length': 'error',
      // Not enforced before the move to Vitest; adopt in a follow-up.
      'vitest/prefer-called-exactly-once-with': 'off',
      'vitest/no-unneeded-async-expect-function': 'off',
      // Tests create throwaway files and repositories in the OS temp directory.
      'sonarjs/publicly-writable-directories': 'off',
      // Tests spawn git and node with controlled arguments.
      'sonarjs/no-os-command-from-path': 'off',
    },
  },
  {
    files: ['**/*.{js,cjs,mjs,ts}'],
    extends: [prettier],
  },
  {
    files: ['**/*.json'],
    language: 'json/json',
    extends: [json.configs.recommended],
  },
]);
