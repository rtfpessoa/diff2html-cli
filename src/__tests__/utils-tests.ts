import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { PassThrough } from 'stream';

import { afterEach, describe, expect, test } from 'vitest';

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

  describe('execute', () => {
    const node = (script: string): [string, string[]] => [process.execPath, ['-e', script]];

    test('should execute command in shell', () => {
      const echoedValue = 'echoed string';
      const result = utils.execute('echo', [echoedValue]);

      expect(result).toBe(`${echoedValue}\n`);
    });

    test('should return the whole output when it is larger than 1 MiB', () => {
      const size = 5 * 1024 * 1024;

      const result = utils.execute(...node(`process.stdout.write('x'.repeat(${size}))`));

      expect(result).toHaveLength(size);
    });

    test('should throw with the stderr of the command when it exits with a non-zero code', () => {
      const [executable, args] = node(`process.stderr.write('fatal: bad revision\\n'); process.exit(2)`);

      expect(() => utils.execute(executable, args)).toThrow(
        new Error(`'${executable} ${args.join(' ')}' exited with code 2: fatal: bad revision`),
      );
    });

    test('should throw without stderr when the failing command printed nothing to it', () => {
      const [executable, args] = node('process.exit(3)');

      expect(() => utils.execute(executable, args)).toThrow(
        new Error(`'${executable} ${args.join(' ')}' exited with code 3`),
      );
    });

    describe('when the command writes several paragraphs to stderr', () => {
      const usageExitCode = 129;
      const firstParagraph = 'Warnung: Kein Git-Repository\nVerwendung: tool [<options>] <path>';
      const stderr = `${firstParagraph}\n\nOptions\n    -p, --patch  generate patch`;

      test.each([
        ['only the first paragraph when it exits with the usage exit code', usageExitCode, firstParagraph],
        ['every paragraph when it exits with another code', 128, stderr],
      ])('should throw with %s', (_, exitCode, expected) => {
        const [executable, args] = node(`process.stderr.write(${JSON.stringify(stderr)}); process.exit(${exitCode})`);

        expect(() => utils.execute(executable, args, [0], usageExitCode)).toThrow(
          new Error(`'${executable} ${args.join(' ')}' exited with code ${exitCode}: ${expected}`),
        );
      });
    });

    // Windows has no signals: a killed process exits with code 1.
    test.skipIf(process.platform === 'win32')('should throw when the command is killed by a signal', () => {
      const [executable, args] = node(`process.kill(process.pid, 'SIGKILL')`);

      expect(() => utils.execute(executable, args)).toThrow(
        new Error(`'${executable} ${args.join(' ')}' was killed by signal SIGKILL`),
      );
    });

    test('should return the output when the exit code is one of the success exit codes', () => {
      const result = utils.execute(...node(`process.stdout.write('changes'); process.exit(1)`), [0, 1]);

      expect(result).toBe('changes');
    });

    test('should throw when a success exit code other than 0 comes with errors and no output', () => {
      const [executable, args] = node(`process.stderr.write('error: Could not access\\n'); process.exit(1)`);

      expect(() => utils.execute(executable, args, [0, 1])).toThrow(
        new Error(`'${executable} ${args.join(' ')}' exited with code 1: error: Could not access`),
      );
    });

    test('should return the output when a success exit code other than 0 comes with output and warnings', () => {
      const script = `process.stdout.write('changes'); process.stderr.write('warning: CRLF\\n'); process.exit(1)`;

      expect(utils.execute(...node(script), [0, 1])).toBe('changes');
    });

    test('should return nothing when a success exit code other than 0 comes with no output and no errors', () => {
      expect(utils.execute(...node('process.exit(1)'), [0, 1])).toBe('');
    });

    test('should throw the spawn error when the executable does not exist', () => {
      expect(() => utils.execute('diff2html-cli-missing-executable', [])).toThrow(
        expect.objectContaining({ code: 'ENOENT' }),
      );
    });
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
