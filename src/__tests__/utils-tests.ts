import { existsSync, mkdtempSync, rmdirSync, unlinkSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { describe, expect, test } from '@jest/globals';

import * as utils from '../utils';

const stringToCompare = 'This is a rand0m preTTy string to write and read a file';

describe('utils', () => {
  test('should write and read file synchronously', () => {
    const fixtureDir = mkdtempSync(join(tmpdir(), 'diff2html-cli-test-'));
    const filePath = join(fixtureDir, 'file.test');
    try {
      utils.writeFile(filePath, stringToCompare);

      const contentRead = utils.readFile(filePath);

      expect(stringToCompare).toBe(contentRead);
    } finally {
      if (existsSync(filePath)) unlinkSync(filePath);
      rmdirSync(fixtureDir);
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
});
