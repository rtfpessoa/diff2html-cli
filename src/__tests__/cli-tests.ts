import { afterEach, describe, expect, test, vi } from 'vitest';

import * as cli from '../cli';

const { readFileSpy, readStdinSpy, writeFileSpy, executeSpy, putSpy, openSpy, clipboardWriteSpy } = vi.hoisted(() => ({
  readFileSpy: vi.fn<() => string>(),
  readStdinSpy: vi.fn<() => Promise<string>>(),
  writeFileSpy: vi.fn<(filePath: string, content: string) => void>(),
  executeSpy:
    vi.fn<(executable: string, args: string[], successExitCodes?: number[], usageExitCode?: number) => string>(),
  putSpy: vi.fn<(url: string, payload: object) => Promise<unknown>>(),
  openSpy: vi.fn<(target: string, options?: object) => Promise<unknown>>(),
  clipboardWriteSpy: vi.fn<(text: string) => Promise<void>>(),
}));

vi.mock('../utils', () => ({
  readFile: readFileSpy,
  readStdin: readStdinSpy,
  execute: executeSpy,
  writeFile: writeFileSpy,
}));
vi.mock('../http-utils', () => ({ put: putSpy }));
vi.mock('open', () => ({ default: openSpy }));
vi.mock('clipboardy', () => ({ default: { write: clipboardWriteSpy } }));

afterEach(() => {
  vi.clearAllMocks();
});

process.argv = ['node', 'diff2html.js', '-i', 'stdin', '--', 'test'];

describe('cli', () => {
  describe('getInput', () => {
    test('should readFile when inputType is `file`', async () => {
      readFileSpy.mockReturnValue('contents');

      await cli.getInput('file', ['lol', 'foo'], []);

      expect(readFileSpy).toHaveBeenCalledTimes(1);
      expect(readFileSpy).toHaveBeenCalledWith('lol');
    });

    test('should readStdin when inputType is `stdin`', async () => {
      readStdinSpy.mockReturnValue(Promise.resolve('contents'));

      await cli.getInput('stdin', ['lol'], []);

      expect(readStdinSpy).toHaveBeenCalledTimes(1);
      expect(readStdinSpy).toHaveBeenCalledWith();
    });

    describe('should execute command when inputType is `command`', () => {
      test('should pass args to git command and add `--no-color` flag', async () => {
        executeSpy.mockReturnValue('');

        await cli.getInput('command', ['foo'], []);

        expect(executeSpy).toHaveBeenCalledTimes(1);
        expect(executeSpy).toHaveBeenCalledWith('git', ['diff', '--no-color', 'foo'], [0, 1], 129);
      });

      test('should not add `--no-color` flag if already in args', async () => {
        executeSpy.mockReturnValue('');

        await cli.getInput('command', ['--no-color'], []);

        expect(executeSpy).toHaveBeenCalledTimes(1);
        expect(executeSpy).toHaveBeenCalledWith('git', ['diff', '--no-color'], [0, 1], 129);
      });

      test('should add default flags if no args are provided', async () => {
        executeSpy.mockReturnValue('');

        await cli.getInput('command', [], []);

        expect(executeSpy).toHaveBeenCalledTimes(1);
        expect(executeSpy).toHaveBeenCalledWith('git', ['diff', '--no-color', '-M', '-C', 'HEAD'], [0, 1], 129);
      });

      describe('when receiving paths to ignore', () => {
        test('should add the `--` separator if it is not already in args', async () => {
          executeSpy.mockReturnValue('');

          await cli.getInput('command', ['foo'], ['some/path']);

          expect(executeSpy).toHaveBeenCalledTimes(1);
          expect(executeSpy).toHaveBeenCalledWith(
            'git',
            ['diff', '--no-color', 'foo', '--', ':(exclude)some/path'],
            [0, 1],
            129,
          );
        });

        test('should not add `--` flag if it is already in args', async () => {
          executeSpy.mockReturnValue('');

          await cli.getInput('command', ['foo', '--', 'other/path'], ['some/path']);

          expect(executeSpy).toHaveBeenCalledTimes(1);
          expect(executeSpy).toHaveBeenCalledWith(
            'git',
            ['diff', '--no-color', 'foo', '--', 'other/path', ':(exclude)some/path'],
            [0, 1],
            129,
          );
        });
      });

      test('should not add `--` flag when there are no paths to ignore', async () => {
        executeSpy.mockReturnValue('');

        await cli.getInput('command', ['bar'], []);

        expect(executeSpy).toHaveBeenCalledTimes(1);
        expect(executeSpy).toHaveBeenCalledWith('git', ['diff', '--no-color', 'bar'], [0, 1], 129);
      });

      test('should reject with the error when git diff fails', async () => {
        executeSpy.mockImplementation(() => {
          throw new Error("'git diff --no-color nope' exited with code 128: fatal: bad revision 'nope'");
        });

        await expect(cli.getInput('command', ['nope'], [])).rejects.toThrow("fatal: bad revision 'nope'");
      });
    });
  });

  describe('preview', () => {
    test('should write the output to a temporary file and open it', async () => {
      writeFileSpy.mockReturnValue();
      openSpy.mockResolvedValue(undefined);

      await cli.preview('a', 'b');

      expect(writeFileSpy).toHaveBeenCalledTimes(1);
      expect(writeFileSpy).toHaveBeenCalledWith(expect.stringMatching(/diff\.b$/), 'a');
      expect(openSpy).toHaveBeenCalledWith(writeFileSpy.mock.calls[0][0], { wait: false });
    });

    test('should reject when the file cannot be opened', async () => {
      openSpy.mockRejectedValue(new Error('no opener'));

      await expect(cli.preview('a', 'b')).rejects.toThrow('no opener');
    });
  });

  describe('postToDiffy', () => {
    test('should call `http.put`', async () => {
      putSpy.mockReturnValue(Promise.resolve({ id: 'foo' }));

      await cli.postToDiffy('a', 'print');

      expect(putSpy).toHaveBeenCalledTimes(1);
      expect(putSpy).toHaveBeenCalledWith('https://diffy.org/api/diff/', { diff: 'a' });
      expect(openSpy).not.toHaveBeenCalled();
      expect(clipboardWriteSpy).not.toHaveBeenCalled();
    });

    test('should open the diff in the browser', async () => {
      putSpy.mockResolvedValue({ id: 'foo' });
      openSpy.mockResolvedValue(undefined);

      await expect(cli.postToDiffy('a', 'browser')).resolves.toBe('https://diffy.org/diff/foo');

      expect(openSpy).toHaveBeenCalledWith('https://diffy.org/diff/foo');
    });

    test('should copy the link to the clipboard', async () => {
      putSpy.mockResolvedValue({ id: 'foo' });
      clipboardWriteSpy.mockResolvedValue();

      await cli.postToDiffy('a', 'pbcopy');

      expect(clipboardWriteSpy).toHaveBeenCalledWith('https://diffy.org/diff/foo');
    });

    test('should surface API errors', async () => {
      putSpy.mockResolvedValue({ error: 'nope' });

      await expect(cli.postToDiffy('a', 'print')).rejects.toThrow('nope');
    });

    test('should fail when the response has no id', async () => {
      putSpy.mockResolvedValue({ other: 1 });

      await expect(cli.postToDiffy('a', 'print')).rejects.toThrow("Could not find 'id'");
    });
  });
});
