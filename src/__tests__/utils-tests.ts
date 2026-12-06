import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { PassThrough } from 'stream';

import { afterEach, describe, expect, test } from '@jest/globals';

import * as utils from '../utils';

const stringToCompare = 'This is a rand0m preTTy string to write and read a file';

describe('utils', () => {
  test('should write and read file synchronously', () => {
    const fixtureDir = mkdtempSync(join(tmpdir(), 'diff2html-cli-test-'));
    try {
      const filePath = join(fixtureDir, 'file.test');
      utils.writeFile(filePath, stringToCompare);

      expect(utils.readFile(filePath)).toBe(stringToCompare);
    } finally {
      rmSync(fixtureDir, { recursive: true, force: true });
    }
  });

  test('should execute command in shell', () => {
    const echoedValue = 'echoed string';
    const result = utils.execute('echo', [echoedValue]);

    expect(result).toBe(`${echoedValue}\n`);
  });

  test('should replace exactly string', () => {
    const result = utils.replaceExactly('my long and nice text', 'long', '$&beautiful');

    expect(result).toBe('my $&beautiful and nice text');
  });

  describe('readStdin', () => {
    const originalStdin = Object.getOwnPropertyDescriptor(process, 'stdin');

    afterEach(() => {
      if (originalStdin) Object.defineProperty(process, 'stdin', originalStdin);
    });

    test('should read all of stdin as UTF-8', async () => {
      const stdin = new PassThrough();
      Object.defineProperty(process, 'stdin', { value: stdin, configurable: true });

      const content = utils.readStdin();
      stdin.write(Buffer.from('diff --git a/ü b/ü\n'));
      stdin.end(Buffer.from('+line\n'));

      await expect(content).resolves.toBe('diff --git a/ü b/ü\n+line\n');
    });
  });
});
