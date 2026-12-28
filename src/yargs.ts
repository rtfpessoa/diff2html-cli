import { readFileSync } from 'fs';

import yargs from 'yargs';
import { hideBin } from 'yargs/helpers';
import { defaultDiff2HtmlConfig } from 'diff2html';
import { ColorSchemeType, OutputFormatType } from 'diff2html/lib/types.js';
import { defaultTemplates } from 'diff2html/lib/diff2html-templates.js';
import { defaultDiff2HtmlUIConfig } from 'diff2html/lib/ui/js/diff2html-ui-base.js';

import {
  StyleType,
  SummaryType,
  LineMatchingType,
  FormatType,
  InputType,
  OutputType,
  DiffyType,
  DiffStyleType,
} from './types.js';

export type Argv = {
  style: StyleType;
  fileContentToggle: boolean;
  synchronisedScroll: boolean;
  highlightCode: boolean;
  highlightMultiline: boolean;
  highlightLanguage: [string, string][];
  stickyFileHeaders: boolean;
  fileListToggle: boolean;
  wrapLines: boolean;
  showInvisibles: boolean;
  fileViewer: boolean;
  maxFileDiffLines?: number;
  diffStyle: DiffStyleType;
  summary: SummaryType;
  matching: LineMatchingType;
  matchWordsThreshold: number;
  matchingMaxComparisons: number;
  diffMaxChanges?: number;
  diffMaxLineLength?: number;
  diffTooBigMessage?: string;
  renderNothingWhenEmpty: boolean;
  maxLineSizeInBlockForComparison: number;
  maxLineLengthHighlight: number;
  srcPrefix?: string;
  dstPrefix?: string;
  format: FormatType;
  input: InputType;
  output: OutputType;
  diffy?: DiffyType;
  file?: string;
  htmlWrapperTemplate?: string;
  rawTemplate: [string, string][];
  title?: string;
  ignore?: string[];
  extraArguments: string[];
  colorScheme: ColorSchemeType;
};

function defaultSummary(): SummaryType {
  if (!defaultDiff2HtmlUIConfig.drawFileList) return 'hidden';
  return defaultDiff2HtmlUIConfig.fileListStartVisible ? 'open' : 'closed';
}

/**
 * Defaults come from diff2html itself, so the CLI renders exactly what the library and its UI would by default.
 * The only deliberate difference is `colorScheme`: diff2html defaults to `light`, the CLI keeps `auto` so the page
 * follows the viewer's system preference.
 */
export const defaults = {
  style: (defaultDiff2HtmlUIConfig.outputFormat === OutputFormatType.SIDE_BY_SIDE ? 'side' : 'line') as StyleType,
  fileContentToggle: defaultDiff2HtmlUIConfig.fileContentToggle,
  synchronisedScroll: defaultDiff2HtmlUIConfig.synchronisedScroll,
  highlightCode: defaultDiff2HtmlUIConfig.highlight,
  // diff2html leaves this option unset and treats anything but `false` as enabled.
  highlightMultiline: true,
  highlightLanguage: [...defaultDiff2HtmlUIConfig.highlightLanguages.entries()],
  stickyFileHeaders: defaultDiff2HtmlUIConfig.stickyFileHeaders,
  fileListToggle: defaultDiff2HtmlUIConfig.fileListToggle,
  wrapLines: defaultDiff2HtmlConfig.wrapLines,
  showInvisibles: defaultDiff2HtmlConfig.showInvisibles,
  // The file viewer is an opt-in diff2html UI mode; the default page renders every file.
  fileViewer: false,
  summary: defaultSummary(),
  diffStyle: defaultDiff2HtmlConfig.diffStyle,
  matching: defaultDiff2HtmlConfig.matching,
  matchWordsThreshold: defaultDiff2HtmlConfig.matchWordsThreshold,
  matchingMaxComparisons: defaultDiff2HtmlConfig.matchingMaxComparisons,
  renderNothingWhenEmpty: defaultDiff2HtmlConfig.renderNothingWhenEmpty,
  maxLineSizeInBlockForComparison: defaultDiff2HtmlConfig.maxLineSizeInBlockForComparison,
  maxLineLengthHighlight: defaultDiff2HtmlConfig.maxLineLengthHighlight,
  colorScheme: ColorSchemeType.AUTO,
  format: 'html',
  input: 'command',
  output: 'preview',
  ignore: [],
  rawTemplate: [],
} satisfies Partial<Argv>;

type ArgvChoices = {
  style: ReadonlyArray<StyleType>;
  summary: ReadonlyArray<SummaryType>;
  diffStyle: ReadonlyArray<DiffStyleType>;
  matching: ReadonlyArray<LineMatchingType>;
  format: ReadonlyArray<FormatType>;
  input: ReadonlyArray<InputType>;
  output: ReadonlyArray<OutputType>;
  diffy: ReadonlyArray<DiffyType>;
  colorScheme: ReadonlyArray<ColorSchemeType>;
};

const choices: ArgvChoices = {
  style: ['line', 'side'],
  summary: ['closed', 'open', 'hidden'],
  diffStyle: ['word', 'char'],
  matching: ['lines', 'words', 'none'],
  format: ['html', 'json'],
  input: ['file', 'command', 'stdin'],
  output: ['preview', 'stdout'],
  diffy: ['browser', 'pbcopy', 'print'],
  colorScheme: [ColorSchemeType.AUTO, ColorSchemeType.DARK, ColorSchemeType.LIGHT],
};

/**
 * Parses repeated `key=value` arguments into pairs. The value may contain `=`; the key may not be empty.
 */
export function parseKeyValuePairs(option: string, format: string): (values: unknown[]) => [string, string][] {
  return (values: unknown[]): [string, string][] =>
    values.map(value => {
      const text = String(value);
      const separator = text.indexOf('=');
      if (separator <= 0 || separator === text.length - 1) {
        throw new Error(`Invalid --${option} value '${text}', expected ${format}`);
      }
      return [text.slice(0, separator), text.slice(separator + 1)];
    });
}

function parseRawTemplates(values: unknown[]): [string, string][] {
  const templates = parseKeyValuePairs('rawTemplate', '<template name>=<file>')(values);
  const unknown = templates.find(([name]) => !Object.hasOwn(defaultTemplates, name));
  if (unknown) {
    throw new Error(`Unknown --rawTemplate name '${unknown[0]}', see the diff2html templates folder for valid names`);
  }
  return templates;
}

/**
 * Validates --maxFileDiffLines here, so a bad value fails the CLI instead of throwing a RangeError in the page.
 */
export function parseMaxFileDiffLines(value: number): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`Invalid --maxFileDiffLines value '${value}', expected a nonnegative integer`);
  }
  return value;
}

/**
 * The CLI's own version. yargs would otherwise look for a package.json from the invoked path, which for an
 * installed CLI is the `node_modules/.bin` link inside another project.
 */
export function cliVersion(): string {
  const packageJson = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  return packageJson.version;
}

const renderingGroup = 'Diff rendering:';
const pageGroup = 'HTML page:';
const ioGroup = 'Input and output:';

export async function setup(): Promise<Argv> {
  const currentYear = new Date().getFullYear();

  const argv = await yargs(hideBin(process.argv))
    .usage('Usage: diff2html [options] [--] [diff args]')
    .option('style', {
      alias: 's',
      describe: 'Output style',
      nargs: 1,
      choices: choices.style,
      default: defaults.style,
    })
    .option('diffStyle', {
      alias: 'd',
      describe: 'Diff style',
      nargs: 1,
      choices: choices.diffStyle,
      default: defaults.diffStyle,
    })
    .option('wrapLines', {
      alias: 'wl',
      describe: 'Wrap long lines instead of scrolling horizontally',
      type: 'boolean',
      default: defaults.wrapLines,
    })
    .option('showInvisibles', {
      alias: 'si',
      describe: 'Mark invisible characters such as carriage returns and control characters',
      type: 'boolean',
      default: defaults.showInvisibles,
    })
    .option('matching', {
      alias: 'lm',
      describe: 'Diff line matching type',
      nargs: 1,
      choices: choices.matching,
      default: defaults.matching,
    })
    .option('matchWordsThreshold', {
      alias: 'lmt',
      describe: 'Diff line matching word threshold',
      nargs: 1,
      type: 'number',
      default: defaults.matchWordsThreshold,
    })
    .option('matchingMaxComparisons', {
      alias: 'lmm',
      describe: 'Diff line matching maximum line comparisons of a block of changes',
      nargs: 1,
      type: 'number',
      default: defaults.matchingMaxComparisons,
    })
    .option('maxLineSizeInBlockForComparison', {
      describe: 'Maximum number of characters of the bigger line in a block to apply comparison',
      nargs: 1,
      type: 'number',
      default: defaults.maxLineSizeInBlockForComparison,
    })
    .option('maxLineLengthHighlight', {
      describe: 'Maximum number of characters in a line to apply highlight',
      nargs: 1,
      type: 'number',
      default: defaults.maxLineLengthHighlight,
    })
    .option('diffMaxChanges', {
      describe: 'Number of changed lines after which a file diff is deemed as too big and not displayed',
      nargs: 1,
      type: 'number',
    })
    .option('diffMaxLineLength', {
      describe: 'Number of characters in a diff line after which a file diff is deemed as too big and not displayed',
      nargs: 1,
      type: 'number',
    })
    .option('diffTooBigMessage', {
      describe: 'Message shown instead of a file diff deemed too big by --diffMaxChanges or --diffMaxLineLength',
      nargs: 1,
      type: 'string',
    })
    .option('renderNothingWhenEmpty', {
      describe: 'Render nothing if the diff shows no change in its comparison',
      type: 'boolean',
      default: defaults.renderNothingWhenEmpty,
    })
    .option('srcPrefix', {
      describe: 'Prefix to remove from source (before) file paths, matching `git diff --src-prefix`',
      nargs: 1,
      type: 'string',
    })
    .option('dstPrefix', {
      describe: 'Prefix to remove from destination (after) file paths, matching `git diff --dst-prefix`',
      nargs: 1,
      type: 'string',
    })
    .option('rawTemplate', {
      alias: 'rt',
      describe: 'Replace a diff2html template with the contents of a file, as <template name>=<file> (repeatable)',
      type: 'array',
      string: true,
      default: defaults.rawTemplate,
      defaultDescription: 'none',
      coerce: parseRawTemplates,
    })
    .group(
      [
        'style',
        'diffStyle',
        'wrapLines',
        'showInvisibles',
        'matching',
        'matchWordsThreshold',
        'matchingMaxComparisons',
        'maxLineSizeInBlockForComparison',
        'maxLineLengthHighlight',
        'diffMaxChanges',
        'diffMaxLineLength',
        'diffTooBigMessage',
        'renderNothingWhenEmpty',
        'srcPrefix',
        'dstPrefix',
        'rawTemplate',
      ],
      renderingGroup,
    )
    .option('colorScheme', {
      alias: 'cs',
      describe: 'Color scheme of HTML output',
      choices: choices.colorScheme,
      default: defaults.colorScheme,
    })
    .option('summary', {
      alias: 'su',
      describe: 'Show files summary',
      choices: choices.summary,
      default: defaults.summary,
    })
    .option('fileListToggle', {
      alias: 'flt',
      describe: 'Allow the files summary to be shown and hidden',
      type: 'boolean',
      default: defaults.fileListToggle,
    })
    .option('fileContentToggle', {
      alias: 'fct',
      describe: 'Show viewed checkbox to toggle file content',
      type: 'boolean',
      default: defaults.fileContentToggle,
    })
    .option('stickyFileHeaders', {
      alias: 'sfh',
      describe: 'Keep file headers visible while scrolling',
      type: 'boolean',
      default: defaults.stickyFileHeaders,
    })
    .option('synchronisedScroll', {
      alias: 'sc',
      describe: 'Synchronised horizontal scroll',
      type: 'boolean',
      default: defaults.synchronisedScroll,
    })
    .option('highlightCode', {
      alias: 'hc',
      describe: 'Highlight Code',
      type: 'boolean',
      default: defaults.highlightCode,
    })
    .option('highlightMultiline', {
      alias: 'hm',
      describe: 'Highlight whole hunks so multi-line constructs (comments, strings) keep their colors',
      type: 'boolean',
      default: defaults.highlightMultiline,
    })
    .option('highlightLanguage', {
      alias: 'hl',
      describe:
        'Highlight files as a language, as <extension or name>=<language>, with the name for files without an extension (repeatable)',
      type: 'array',
      string: true,
      default: defaults.highlightLanguage,
      defaultDescription: 'none',
      coerce: parseKeyValuePairs('highlightLanguage', '<extension or name>=<language>'),
    })
    .option('fileViewer', {
      alias: 'fv',
      describe: 'Show one file at a time, picked from a file list, rendering it in the browser',
      type: 'boolean',
      default: defaults.fileViewer,
    })
    .option('maxFileDiffLines', {
      describe: 'Ask before rendering a file with more diff lines than this in the file viewer',
      nargs: 1,
      type: 'number',
      coerce: parseMaxFileDiffLines,
    })
    .option('title', {
      alias: 't',
      describe: 'Page title for HTML output',
      nargs: 1,
      type: 'string',
    })
    .option('htmlWrapperTemplate', {
      alias: 'hwt',
      describe: 'Use a custom template when generating markup',
      nargs: 1,
      type: 'string',
    })
    .group(
      [
        'colorScheme',
        'summary',
        'fileListToggle',
        'fileContentToggle',
        'stickyFileHeaders',
        'synchronisedScroll',
        'highlightCode',
        'highlightMultiline',
        'highlightLanguage',
        'fileViewer',
        'maxFileDiffLines',
        'title',
        'htmlWrapperTemplate',
      ],
      pageGroup,
    )
    .option('format', {
      alias: 'f',
      describe: 'Output format',
      nargs: 1,
      choices: choices.format,
      default: defaults.format,
    })
    .option('input', {
      alias: 'i',
      describe: 'Diff input source',
      nargs: 1,
      choices: choices.input,
      default: defaults.input,
    })
    .option('output', {
      alias: 'o',
      describe: 'Output destination',
      nargs: 1,
      choices: choices.output,
      default: defaults.output,
    })
    .option('diffy', {
      alias: 'u',
      describe: 'Upload to diffy.org',
      nargs: 1,
      choices: choices.diffy,
    })
    .option('file', {
      alias: 'F',
      describe: 'Send output to file (overrides output option)',
      nargs: 1,
      type: 'string',
    })
    .option('ignore', {
      alias: 'ig',
      describe: 'ignore a file',
      type: 'array',
      default: defaults.ignore,
    })
    .group(['format', 'input', 'output', 'diffy', 'file', 'ignore'], ioGroup)
    .example(
      'diff2html -s line -f html -d word -i command -o preview -- -M HEAD~1',
      'diff last commit, line by line, word comparison between lines,' +
        'previewed in the browser and input from git diff command',
    )
    .example('diff2html', 'diff every change since the last commit, running git diff -M -C HEAD')
    .example('diff2html -- -M', 'only the changes not staged yet; git arguments replace the -M -C HEAD defaults')
    .example('diff2html -i file -- my-file-diff.diff', 'reading the input from a file')
    .example('diff2html -f json -o stdout -- -M HEAD~1', 'print json format to stdout')
    .example('diff2html -F my-pretty-diff.html -- -M HEAD~1', 'print to file')
    .example('diff2html --ig package-lock.json yarn.lock', 'ignore two particular files when generating the diff')
    .example('diff2html -s side --wl -- -M HEAD~1', 'side by side, wrapping long lines')
    .example('diff2html --hl tpl=html --hl conf=ini -- -M HEAD~1', 'highlight .tpl files as HTML and .conf as INI')
    .example(
      'diff2html --hl jenkinsfile=groovy --hl bashrc=bash -- -M HEAD~1',
      'highlight Jenkinsfile as Groovy and .bashrc as Bash',
    )
    .help()
    .alias('help', 'h')
    .alias('help', '?')
    .version(cliVersion())
    .alias('version', 'v')
    .epilog(
      `© 2014-${currentYear} rtfpessoa
      For more information, check out https://diff2html.xyz/
      For support, check out https://github.com/rtfpessoa/diff2html-cli`,
    )
    .strictOptions(true)
    .recommendCommands().argv;

  return {
    ...argv,
    ignore: argv.ignore?.map(String) || [],
    extraArguments: argv._.map(String),
  };
}
