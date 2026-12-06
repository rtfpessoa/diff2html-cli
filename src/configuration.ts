import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

import { Configuration } from './types.js';
import { Argv } from './yargs.js';
import { Diff2HtmlConfig } from 'diff2html';
import { OutputFormatType, DiffStyleType, LineMatchingType } from 'diff2html/lib/types.js';

const outputFormats: Record<Argv['style'], OutputFormatType> = {
  line: OutputFormatType.LINE_BY_LINE,
  side: OutputFormatType.SIDE_BY_SIDE,
};

const diffStyles: Record<Argv['diffStyle'], DiffStyleType> = {
  word: DiffStyleType.WORD,
  char: DiffStyleType.CHAR,
};

const lineMatchings: Record<Argv['matching'], LineMatchingType> = {
  lines: LineMatchingType.LINES,
  words: LineMatchingType.WORDS,
  none: LineMatchingType.NONE,
};

export function parseArgv(argv: Argv): [Diff2HtmlConfig, Configuration] {
  const { diffTooBigMessage } = argv;
  const diff2htmlOptions: Diff2HtmlConfig = {
    outputFormat: outputFormats[argv.style],
    diffStyle: diffStyles[argv.diffStyle],
    matching: lineMatchings[argv.matching],
    drawFileList: argv.summary !== 'hidden',
    matchWordsThreshold: argv.matchWordsThreshold,
    matchingMaxComparisons: argv.matchingMaxComparisons,
    diffMaxChanges: argv.diffMaxChanges,
    diffMaxLineLength: argv.diffMaxLineLength,
    renderNothingWhenEmpty: argv.renderNothingWhenEmpty,
    maxLineSizeInBlockForComparison: argv.maxLineSizeInBlockForComparison,
    maxLineLengthHighlight: argv.maxLineLengthHighlight,
    colorScheme: argv.colorScheme,
    wrapLines: argv.wrapLines,
    showInvisibles: argv.showInvisibles,
    srcPrefix: argv.srcPrefix,
    dstPrefix: argv.dstPrefix,
    diffTooBigMessage: diffTooBigMessage === undefined ? undefined : (): string => diffTooBigMessage,
  };

  const defaultPageTitle = 'Diff to HTML by rtfpessoa';
  const defaultPageHeader = 'Diff to HTML by <a href="https://github.com/rtfpessoa">rtfpessoa</a>';
  const defaultWrapperTemplate = resolve(__dirname, '..', 'template.html');
  const configuration: Configuration = {
    showFilesOpen: argv.summary === 'open' || false,
    fileContentToggle: argv.fileContentToggle,
    synchronisedScroll: argv.synchronisedScroll,
    highlightCode: argv.highlightCode,
    highlightMultiline: argv.highlightMultiline,
    highlightLanguages: argv.highlightLanguage,
    stickyFileHeaders: argv.stickyFileHeaders,
    fileListToggle: argv.fileListToggle,
    fileViewer: argv.fileViewer,
    maxFileDiffLines: argv.maxFileDiffLines,
    formatType: argv.format,
    outputDestinationType: argv.output,
    outputDestinationFile: argv.file,
    inputSource: argv.input,
    diffyType: argv.diffy,
    htmlWrapperTemplate: argv.htmlWrapperTemplate || defaultWrapperTemplate,
    rawTemplates: argv.rawTemplate,
    pageTitle: argv.title || defaultPageTitle,
    pageHeader: argv.title || defaultPageHeader,
    ignore: argv.ignore || [],
  };

  return [diff2htmlOptions, configuration];
}
