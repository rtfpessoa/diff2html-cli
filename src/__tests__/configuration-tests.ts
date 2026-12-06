import { fileURLToPath } from 'url';

import { describe, expect, test } from '@jest/globals';

import { parseArgv } from '../configuration';
import { Argv, defaults } from '../yargs';

const defaultArgv: Argv = { ...defaults, extraArguments: [] };

function options(overrides: Partial<Argv>): ReturnType<typeof parseArgv> {
  return parseArgv({ ...defaultArgv, ...overrides });
}

describe('parseArgv', () => {
  test('should map the default arguments', () => {
    const [diff2htmlOptions, configuration] = options({});

    expect(diff2htmlOptions).toStrictEqual({
      outputFormat: 'line-by-line',
      diffStyle: 'word',
      matching: 'none',
      drawFileList: true,
      matchWordsThreshold: 0.25,
      matchingMaxComparisons: 2500,
      diffMaxChanges: undefined,
      diffMaxLineLength: undefined,
      renderNothingWhenEmpty: false,
      maxLineSizeInBlockForComparison: 200,
      maxLineLengthHighlight: 10000,
      colorScheme: 'auto',
      wrapLines: false,
      srcPrefix: undefined,
      dstPrefix: undefined,
      diffTooBigMessage: undefined,
      showInvisibles: false,
    });
    expect(configuration).toStrictEqual({
      showFilesOpen: false,
      fileContentToggle: true,
      synchronisedScroll: true,
      highlightCode: true,
      highlightMultiline: true,
      highlightLanguages: [],
      stickyFileHeaders: true,
      fileListToggle: true,
      formatType: 'html',
      outputDestinationType: 'preview',
      outputDestinationFile: undefined,
      inputSource: 'command',
      diffyType: undefined,
      htmlWrapperTemplate: fileURLToPath(new URL('../../template.html', import.meta.url)),
      rawTemplates: [],
      pageTitle: 'Diff to HTML by rtfpessoa',
      pageHeader: 'Diff to HTML by <a href="https://github.com/rtfpessoa">rtfpessoa</a>',
      ignore: [],
      fileViewer: false,
      maxFileDiffLines: undefined,
    });
  });

  describe('diff2html options', () => {
    test.each<[Partial<Argv>, Record<string, unknown>]>([
      [{ style: 'side' }, { outputFormat: 'side-by-side' }],
      [{ style: 'line' }, { outputFormat: 'line-by-line' }],
      [{ diffStyle: 'char' }, { diffStyle: 'char' }],
      [{ matching: 'lines' }, { matching: 'lines' }],
      [{ matching: 'words' }, { matching: 'words' }],
      [{ summary: 'hidden' }, { drawFileList: false }],
      [{ summary: 'open' }, { drawFileList: true }],
      [{ matchWordsThreshold: 0.6 }, { matchWordsThreshold: 0.6 }],
      [{ matchingMaxComparisons: 7 }, { matchingMaxComparisons: 7 }],
      [{ diffMaxChanges: 3 }, { diffMaxChanges: 3 }],
      [{ diffMaxLineLength: 9 }, { diffMaxLineLength: 9 }],
      [{ renderNothingWhenEmpty: true }, { renderNothingWhenEmpty: true }],
      [{ maxLineSizeInBlockForComparison: 11 }, { maxLineSizeInBlockForComparison: 11 }],
      [{ maxLineLengthHighlight: 12 }, { maxLineLengthHighlight: 12 }],
      [{ colorScheme: 'dark' as Argv['colorScheme'] }, { colorScheme: 'dark' }],
      [{ colorScheme: 'light' as Argv['colorScheme'] }, { colorScheme: 'light' }],
      [{ wrapLines: true }, { wrapLines: true }],
      [{ srcPrefix: 'SRC/' }, { srcPrefix: 'SRC/' }],
      [{ dstPrefix: 'DST/' }, { dstPrefix: 'DST/' }],
      [{ showInvisibles: true }, { showInvisibles: true }],
    ])('should map %j', (argv, expected) => {
      expect(options(argv)[0]).toMatchObject(expected);
    });

    test('should turn --diffTooBigMessage into the diff2html message callback', () => {
      const [diff2htmlOptions] = options({ diffTooBigMessage: 'Too big to show' });

      expect(diff2htmlOptions.diffTooBigMessage?.(0)).toBe('Too big to show');
      expect(diff2htmlOptions.diffTooBigMessage?.(7)).toBe('Too big to show');
    });
  });

  describe('CLI configuration', () => {
    test.each<[Partial<Argv>, Record<string, unknown>]>([
      [{ summary: 'open' }, { showFilesOpen: true }],
      [{ summary: 'closed' }, { showFilesOpen: false }],
      [{ summary: 'hidden' }, { showFilesOpen: false }],
      [{ fileContentToggle: false }, { fileContentToggle: false }],
      [{ synchronisedScroll: false }, { synchronisedScroll: false }],
      [{ highlightCode: false }, { highlightCode: false }],
      [{ highlightMultiline: false }, { highlightMultiline: false }],
      [{ highlightLanguage: [['tpl', 'html']] }, { highlightLanguages: [['tpl', 'html']] }],
      [{ stickyFileHeaders: false }, { stickyFileHeaders: false }],
      [{ fileListToggle: false }, { fileListToggle: false }],
      [{ format: 'json' }, { formatType: 'json' }],
      [{ output: 'stdout' }, { outputDestinationType: 'stdout' }],
      [{ file: 'out.html' }, { outputDestinationFile: 'out.html' }],
      [{ input: 'stdin' }, { inputSource: 'stdin' }],
      [{ input: 'file' }, { inputSource: 'file' }],
      [{ diffy: 'pbcopy' }, { diffyType: 'pbcopy' }],
      [{ htmlWrapperTemplate: 'custom.html' }, { htmlWrapperTemplate: 'custom.html' }],
      [{ rawTemplate: [['generic-line', 'line.mustache']] }, { rawTemplates: [['generic-line', 'line.mustache']] }],
      [{ title: 'My <b>diff</b>' }, { pageTitle: 'My <b>diff</b>', pageHeader: 'My <b>diff</b>' }],
      [{ ignore: ['yarn.lock'] }, { ignore: ['yarn.lock'] }],
      [{ fileViewer: true }, { fileViewer: true }],
      [{ maxFileDiffLines: 500 }, { maxFileDiffLines: 500 }],
    ])('should map %j', (argv, expected) => {
      expect(options(argv)[1]).toMatchObject(expected);
    });
  });
});
