import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { writeSync } from 'clipboardy';
import open from 'open';

import * as cli from '../cli';
import { parseArgv } from '../configuration';
import { put } from '../http-utils';
import * as utils from '../utils';
import { setup } from '../yargs';

jest.mock('child_process');
jest.mock('clipboardy', () => ({ writeSync: jest.fn() }));
jest.mock('open', () => jest.fn());
jest.mock('../utils');
jest.mock('../http-utils', () => ({ put: jest.fn() }));
jest.mock('../logger', () => ({ print: jest.fn() }));

const readFileSpy = jest.mocked(utils.readFile);
const readStdinSpy = jest.mocked(utils.readStdin);
const writeFileSpy = jest.mocked(utils.writeFile);
const executeSpy = jest.mocked(utils.execute);
const putSpy = jest.mocked(put);

beforeEach(() => {
  const { existsSync } = fs;
  jest.spyOn(fs, 'existsSync').mockImplementation(file => file !== '/run/.containerenv' && existsSync(file));
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.resetAllMocks();
});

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

  describe('getOutput', () => {
    test('should fail with exit code 4 if the template does not exist', async () => {
      const argv = process.argv;
      const exitCode = process.exitCode;
      const template = path.join(__filename, 'missing-template.html');
      try {
        process.argv = ['node', 'diff2html.js', '--hwt', template];
        const [options, config] = parseArgv(await setup());

        expect(() => cli.getOutput(options, config, 'input')).toThrow(`Template ('${template}') not found!`);
        expect(process.exitCode).toBe(4);
      } finally {
        process.argv = argv;
        process.exitCode = exitCode;
      }
    });
  });

  describe('preview', () => {
    test('should write the preview file and pass its path to the opener', () => {
      cli.preview('output', 'html');

      const filePath = path.resolve(os.tmpdir(), 'diff.html');
      expect(writeFileSpy).toHaveBeenCalledTimes(1);
      expect(writeFileSpy).toHaveBeenCalledWith(filePath, 'output');
      expect(open).toHaveBeenCalledWith(filePath, { wait: false });
    });
  });

  describe('postToDiffy', () => {
    const diffUrl = 'https://diffy.org/diff/foo';

    test('should request a link without opening it or copying it in print mode', async () => {
      putSpy.mockResolvedValue({ id: 'foo' });

      await expect(cli.postToDiffy('a', 'print')).resolves.toBe(diffUrl);

      expect(putSpy).toHaveBeenCalledTimes(1);
      expect(putSpy).toHaveBeenCalledWith('https://diffy.org/api/diff/', { diff: 'a' });
      expect(open).not.toHaveBeenCalled();
      expect(writeSync).not.toHaveBeenCalled();
    });

    test('should pass the generated link to the opener in browser mode', async () => {
      putSpy.mockResolvedValue({ id: 'foo' });

      await cli.postToDiffy('a', 'browser');

      expect(open).toHaveBeenCalledWith(diffUrl, { wait: false });
      expect(writeSync).not.toHaveBeenCalled();
    });

    test('should pass the generated link to the clipboard adapter in pbcopy mode', async () => {
      putSpy.mockResolvedValue({ id: 'foo' });

      await cli.postToDiffy('a', 'pbcopy');

      expect(writeSync).toHaveBeenCalledWith(diffUrl);
      expect(open).not.toHaveBeenCalled();
    });

    test('should report an API error response', async () => {
      putSpy.mockResolvedValue({ error: 'Upload failed' });

      await expect(cli.postToDiffy('a', 'print')).rejects.toThrow('Upload failed');
    });

    test('should reject a response without an id or an API error', async () => {
      putSpy.mockResolvedValue({});

      await expect(cli.postToDiffy('a', 'print')).rejects.toThrow("Could not find 'id'");
    });
  });
});
