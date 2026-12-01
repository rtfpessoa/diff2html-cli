import { fileURLToPath } from 'node:url';

import js from '@eslint/js';
import json from '@eslint/json';
import tsPlugin from '@typescript-eslint/eslint-plugin';
import { defineConfig, globalIgnores, includeIgnoreFile } from 'eslint/config';
import prettier from 'eslint-config-prettier/flat';
import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript';
import importX from 'eslint-plugin-import-x';
import jest from 'eslint-plugin-jest';
import node from 'eslint-plugin-n';
import optimizeRegex from 'eslint-plugin-optimize-regex';
import promise from 'eslint-plugin-promise';
import sonarjs from 'eslint-plugin-sonarjs';
import globals from 'globals';

const projectFile = name => fileURLToPath(new URL(name, import.meta.url));

export default defineConfig([
  includeIgnoreFile(projectFile('.gitignore'), { gitignoreResolution: true }),
  globalIgnores(['build/']),
  {
    files: ['**/*.{js,cjs,mjs,jsx,ts,tsx}'],
    extends: [
      js.configs.recommended,
      importX.flatConfigs.errors,
      importX.flatConfigs.warnings,
      node.configs['flat/recommended-module'],
      promise.configs['flat/recommended'],
      sonarjs.configs.recommended,
    ],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    plugins: { 'optimize-regex': optimizeRegex },
    rules: {
      'import-x/no-unresolved': 'error',
      'n/no-missing-import': 'off', // import-x resolves both TS source and JS output specifiers.
      'n/no-unpublished-bin': 'error',
      'n/no-unsupported-features/es-syntax': 'off', // TS targets the supported runtime syntax.
      'optimize-regex/optimize-regex': 'error',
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
    files: ['eslint.config.mjs'],
    settings: { n: { version: '^20.19.0 || ^22.13.0 || >=24' } },
  },
  {
    files: ['**/*.cjs', 'bin/**/*.js'],
    languageOptions: { sourceType: 'commonjs' },
  },
  {
    files: ['bin/diff2html.js'],
    // Check the entry point source before the build emits lib/main.js.
    rules: {
      'n/no-missing-require': [
        'error',
        { resolverConfig: { alias: { '../lib/main.js$': projectFile('src/main.ts') } } },
      ],
    },
  },
  {
    files: ['**/*.jsx'],
    languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
  },
  {
    files: ['**/*.{js,jsx}'],
    settings: { 'import-x/parsers': { '@typescript-eslint/parser': ['.jsx', '.ts', '.tsx'] } },
  },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tsPlugin.configs['flat/recommended'], importX.flatConfigs.typescript],
  },
  {
    // Match Jest's default test discovery.
    files: ['**/__tests__/**/*.[jt]s?(x)', '**/?(*.)+(spec|test).[tj]s?(x)'],
    extends: [jest.configs['flat/recommended'], jest.configs['flat/style']],
  },
  {
    files: ['**/*.{js,cjs,mjs,jsx,ts,tsx}'],
    extends: [prettier],
  },
  {
    files: ['**/*.json'],
    language: 'json/json',
    extends: [json.configs.recommended],
  },
]);
