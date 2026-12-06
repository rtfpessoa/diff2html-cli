import { fileURLToPath } from 'url';

import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { Diff2HtmlConfig } from 'diff2html';

import { Configuration, DiffyType, InputType } from '../types';

let command: typeof import('../main');

const getInputSpy: jest.Mock<(inputType: InputType, inputArgs: string[], ignore: string[]) => Promise<string>> =
  jest.fn();
const getOutputSpy: jest.Mock<(options: Diff2HtmlConfig, config: Configuration, input: string) => string> = jest.fn();
const previewSpy: jest.Mock<(content: string, format: string) => Promise<void>> = jest.fn();
const postToDiffySpy: jest.Mock<(diff: string, diffyOutput: DiffyType) => Promise<string>> = jest.fn();
jest.unstable_mockModule('../cli', async () => ({
  getInput: getInputSpy,
  getOutput: getOutputSpy,
  preview: previewSpy,
  postToDiffy: postToDiffySpy,
}));

const writeFileSpy: jest.Mock<(filePath: string, content: string) => void> = jest.fn();
jest.unstable_mockModule('../utils', async () => ({ writeFile: writeFileSpy }));

const printSpy: jest.Mock<(message: string) => void> = jest.fn();
const errorSpy: jest.Mock<(message: string) => void> = jest.fn();
jest.unstable_mockModule('../logger', async () => ({ print: printSpy, error: errorSpy, warn: jest.fn() }));

async function run(...args: string[]): Promise<void> {
  process.argv = ['node', 'diff2html.js', ...args];
  await command.main();
}

beforeEach(async () => {
  command = await import('../main');
  getInputSpy.mockResolvedValue('input');
  getOutputSpy.mockReturnValue('output');
  previewSpy.mockResolvedValue();
});

afterEach(() => {
  jest.clearAllMocks();
  process.exitCode = undefined;
});

describe('main', () => {
  test('should parse input and preview the output', async () => {
    await run('-i', 'file', '--', 'test');

    expect(getInputSpy).toHaveBeenCalledWith('file', ['test'], []);
    expect(getOutputSpy).toHaveBeenCalledTimes(1);
    expect(getOutputSpy).toHaveBeenCalledWith(
      {
        diffMaxChanges: undefined,
        diffMaxLineLength: undefined,
        diffStyle: 'word',
        drawFileList: true,
        matchWordsThreshold: 0.25,
        matching: 'none',
        matchingMaxComparisons: 2500,
        maxLineLengthHighlight: 10000,
        maxLineSizeInBlockForComparison: 200,
        outputFormat: 'line-by-line',
        renderNothingWhenEmpty: false,
        showInvisibles: false,
        colorScheme: 'auto',
        wrapLines: false,
        srcPrefix: undefined,
        dstPrefix: undefined,
        diffTooBigMessage: undefined,
      },
      expect.objectContaining({
        formatType: 'html',
        htmlWrapperTemplate: fileURLToPath(new URL('../../template.html', import.meta.url)),
        inputSource: 'file',
        outputDestinationType: 'preview',
      }),
      'input',
    );
    expect(previewSpy).toHaveBeenCalledWith('output', 'html');
    expect(process.exitCode).toBeUndefined();
  });

  test('should pass the ignored files to the diff command', async () => {
    await run('--ig', 'yarn.lock', 'package-lock.json', '--', 'HEAD~1');

    expect(getInputSpy).toHaveBeenCalledWith('command', ['HEAD~1'], ['yarn.lock', 'package-lock.json']);
  });

  test('should print the output to stdout', async () => {
    await run('-o', 'stdout', '-f', 'json');

    expect(printSpy).toHaveBeenCalledWith('output');
    expect(previewSpy).not.toHaveBeenCalled();
  });

  test('should write the output to a file, overriding the output option', async () => {
    await run('-o', 'stdout', '-F', 'out.html');

    expect(writeFileSpy).toHaveBeenCalledWith('out.html', 'output');
    expect(printSpy).not.toHaveBeenCalled();
    expect(previewSpy).not.toHaveBeenCalled();
  });

  test('should upload to Diffy instead of rendering', async () => {
    postToDiffySpy.mockResolvedValue('https://diffy.org/diff/x');

    await run('-u', 'pbcopy');

    expect(postToDiffySpy).toHaveBeenCalledWith('input', 'pbcopy');
    expect(getOutputSpy).not.toHaveBeenCalled();
  });

  test('should fail with exit code 3 when the input is empty', async () => {
    getInputSpy.mockResolvedValue('');

    await run();

    expect(process.exitCode).toBe(3);
    expect(errorSpy).toHaveBeenCalledWith('The input is empty. Try again.');
    expect(getOutputSpy).not.toHaveBeenCalled();
  });

  test('should render an empty input with --renderNothingWhenEmpty', async () => {
    getInputSpy.mockResolvedValue('');

    await run('--renderNothingWhenEmpty', '-o', 'stdout');

    expect(process.exitCode).toBeUndefined();
    expect(getOutputSpy).toHaveBeenCalledWith(expect.anything(), expect.anything(), '');
    expect(printSpy).toHaveBeenCalledWith('output');
  });

  test('should print the error message and exit with code 1', async () => {
    getOutputSpy.mockImplementation(() => {
      throw new Error('boom');
    });

    await run('-o', 'stdout');

    expect(process.exitCode).toBe(1);
    expect(errorSpy).toHaveBeenCalledWith('Error: boom');
  });

  test('should keep a specific exit code set before the error', async () => {
    getOutputSpy.mockImplementation(() => {
      process.exitCode = 4;
      throw new Error('Template not found');
    });

    await run('-o', 'stdout');

    expect(process.exitCode).toBe(4);
  });

  test('should report a failure to open the preview', async () => {
    previewSpy.mockRejectedValue(new Error('no browser'));

    await run();

    expect(process.exitCode).toBe(1);
    expect(errorSpy).toHaveBeenCalledWith('Error: no browser');
  });

  test('should report values that are not errors', async () => {
    getInputSpy.mockRejectedValue('plain failure');

    await run();

    expect(process.exitCode).toBe(1);
    expect(errorSpy).toHaveBeenCalledWith('plain failure');
  });
});
