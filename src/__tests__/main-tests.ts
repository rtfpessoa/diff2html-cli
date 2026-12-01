import { resolve } from 'path';
import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { ColorSchemeType } from 'diff2html/lib/types.js';

import * as cli from '../cli';
import * as log from '../logger';
import * as command from '../main';

jest.mock('../cli', () => ({
  getInput: jest.fn(),
  getOutput: jest.fn(),
  preview: jest.fn(),
}));
jest.mock('../logger', () => ({ error: jest.fn() }));

const getInputSpy = jest.mocked(cli.getInput);
const getOutputSpy = jest.mocked(cli.getOutput);
const previewSpy = jest.mocked(cli.preview);
const { argv, exitCode } = process;

beforeEach(() => {
  process.argv = ['node', 'diff2html.js', '-i', 'file', '--', 'test'];
});

afterEach(() => {
  process.argv = argv;
  process.exitCode = exitCode;
  jest.resetAllMocks();
});

describe('main', () => {
  test('should parse input and run', async () => {
    getInputSpy.mockResolvedValue('input');
    getOutputSpy.mockReturnValue('output');

    await command.main();

    expect(getInputSpy).toHaveBeenCalledTimes(1);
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
        matchingMaxComparisons: 1000,
        maxLineLengthHighlight: 10000,
        maxLineSizeInBlockForComparison: 200,
        outputFormat: 'line-by-line',
        renderNothingWhenEmpty: false,
        colorScheme: ColorSchemeType.AUTO,
      },
      {
        diffyType: undefined,
        fileContentToggle: true,
        formatType: 'html',
        highlightCode: true,
        htmlWrapperTemplate: resolve(__dirname, '../../template.html'),
        ignore: [],
        inputSource: 'file',
        outputDestinationFile: undefined,
        outputDestinationType: 'preview',
        pageHeader: 'Diff to HTML by <a href="https://github.com/rtfpessoa">rtfpessoa</a>',
        pageTitle: 'Diff to HTML by rtfpessoa',
        showFilesOpen: false,
        synchronisedScroll: true,
      },
      'input',
    );
    expect(previewSpy).toHaveBeenCalledWith('output', 'html');
  });

  test('should report an empty input and exit with code 3', async () => {
    getInputSpy.mockResolvedValue('');

    await command.main();

    expect(process.exitCode).toBe(3);
    expect(log.error).toHaveBeenCalledWith('The input is empty. Try again.');
    expect(getOutputSpy).not.toHaveBeenCalled();
  });

  test('should report an input error and exit with code 1', async () => {
    const error = new Error('Could not read input');
    getInputSpy.mockRejectedValue(error);

    await command.main();

    expect(process.exitCode).toBe(1);
    expect(jest.mocked(log.error).mock.calls).toEqual([[error]]);
    expect(getOutputSpy).not.toHaveBeenCalled();
  });
});
