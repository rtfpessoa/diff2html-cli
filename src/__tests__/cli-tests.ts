import { jest } from '@jest/globals';

let cli: typeof import('../cli');

const readFileSpy: jest.Mock<() => string> = jest.fn();
const readStdinSpy: jest.Mock<() => Promise<string>> = jest.fn();
const writeFileSpy: jest.Mock<(filePath: string, content: string) => void> = jest.fn();
const executeSpy: jest.Mock<(executable: string, args: string[]) => string> = jest.fn();
jest.unstable_mockModule('../utils', async () => ({
  readFile: readFileSpy,
  readStdin: readStdinSpy,
  execute: executeSpy,
  writeFile: writeFileSpy,
}));

const putSpy: jest.Mock<(url: string, payload: object) => Promise<unknown>> = jest.fn();
jest.unstable_mockModule('../http-utils', async () => ({
  put: putSpy,
}));

const openSpy: jest.Mock<(target: string, options?: object) => Promise<unknown>> = jest.fn();
jest.unstable_mockModule('open', async () => ({ default: openSpy }));

const clipboardWriteSpy: jest.Mock<(text: string) => Promise<void>> = jest.fn();
jest.unstable_mockModule('clipboardy', async () => ({ default: { write: clipboardWriteSpy } }));

beforeEach(async () => {
  cli = await import('../cli');
});

afterEach(() => {
  jest.clearAllMocks();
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
        expect(executeSpy).toHaveBeenCalledWith('git', ['diff', '--no-color', 'foo']);
      });

      test('should not add `--no-color` flag if already in args', async () => {
        executeSpy.mockReturnValue('');

        await cli.getInput('command', ['--no-color'], []);

        expect(executeSpy).toHaveBeenCalledTimes(1);
        expect(executeSpy).toHaveBeenCalledWith('git', ['diff', '--no-color']);
      });

      test('should add default flags if no args are provided', async () => {
        executeSpy.mockReturnValue('');

        await cli.getInput('command', [], []);

        expect(executeSpy).toHaveBeenCalledTimes(1);
        expect(executeSpy).toHaveBeenCalledWith('git', ['diff', '--no-color', '-M', '-C', 'HEAD']);
      });

      describe('when receiving paths to ignore', () => {
        test('should add the `--` separator if it is not already in args', async () => {
          executeSpy.mockReturnValue('');

          await cli.getInput('command', ['foo'], ['some/path']);

          expect(executeSpy).toHaveBeenCalledTimes(1);
          expect(executeSpy).toHaveBeenCalledWith('git', ['diff', '--no-color', 'foo', '--', ':(exclude)some/path']);
        });

        test('should not add `--` flag if it is already in args', async () => {
          executeSpy.mockReturnValue('');

          await cli.getInput('command', ['foo', '--', 'other/path'], ['some/path']);

          expect(executeSpy).toHaveBeenCalledTimes(1);
          expect(executeSpy).toHaveBeenCalledWith('git', [
            'diff',
            '--no-color',
            'foo',
            '--',
            'other/path',
            ':(exclude)some/path',
          ]);
        });
      });

      test('should not add `--` flag when there are no paths to ignore', async () => {
        executeSpy.mockReturnValue('');

        await cli.getInput('command', ['bar'], []);

        expect(executeSpy).toHaveBeenCalledTimes(1);
        expect(executeSpy).toHaveBeenCalledWith('git', ['diff', '--no-color', 'bar']);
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
