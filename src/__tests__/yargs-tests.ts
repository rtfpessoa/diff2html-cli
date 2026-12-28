import { describe, expect, test } from 'vitest';
import { defaultDiff2HtmlConfig } from 'diff2html';
import { defaultDiff2HtmlUIConfig } from 'diff2html/lib/ui/js/diff2html-ui-base.js';

import { readFileSync } from 'fs';

import { Argv, cliVersion, defaults, parseKeyValuePairs, parseMaxFileDiffLines, setup } from '../yargs';

async function parse(...args: string[]): Promise<Argv> {
  process.argv = ['node', 'diff2html.js', ...args];
  return setup();
}

describe('yargs', () => {
  describe('defaults', () => {
    test('should follow the diff2html library defaults', () => {
      expect(defaults).toMatchObject({
        diffStyle: defaultDiff2HtmlConfig.diffStyle,
        matching: defaultDiff2HtmlConfig.matching,
        matchWordsThreshold: defaultDiff2HtmlConfig.matchWordsThreshold,
        matchingMaxComparisons: defaultDiff2HtmlConfig.matchingMaxComparisons,
        maxLineSizeInBlockForComparison: defaultDiff2HtmlConfig.maxLineSizeInBlockForComparison,
        maxLineLengthHighlight: defaultDiff2HtmlConfig.maxLineLengthHighlight,
        renderNothingWhenEmpty: defaultDiff2HtmlConfig.renderNothingWhenEmpty,
        wrapLines: defaultDiff2HtmlConfig.wrapLines,
        showInvisibles: defaultDiff2HtmlConfig.showInvisibles,
      });
      expect(defaults.style).toBe(defaultDiff2HtmlConfig.outputFormat === 'side-by-side' ? 'side' : 'line');
      expect(defaults.summary).toBe('closed');
      expect(defaultDiff2HtmlConfig.drawFileList).toBe(true);
    });

    test('should follow the diff2html UI defaults', () => {
      expect(defaults).toMatchObject({
        fileContentToggle: defaultDiff2HtmlUIConfig.fileContentToggle,
        synchronisedScroll: defaultDiff2HtmlUIConfig.synchronisedScroll,
        highlightCode: defaultDiff2HtmlUIConfig.highlight,
        stickyFileHeaders: defaultDiff2HtmlUIConfig.stickyFileHeaders,
        fileListToggle: defaultDiff2HtmlUIConfig.fileListToggle,
        highlightLanguage: [...defaultDiff2HtmlUIConfig.highlightLanguages.entries()],
      });
      // diff2html leaves highlightMultiline unset and only disables it when it is `false`.
      expect(defaultDiff2HtmlUIConfig).not.toHaveProperty('highlightMultiline');
      expect(defaults.highlightMultiline).toBe(true);
      expect(defaultDiff2HtmlUIConfig.fileListStartVisible).toBe(false);
    });

    test('should keep the auto color scheme instead of the diff2html light default', () => {
      expect(defaultDiff2HtmlConfig.colorScheme).toBe('light');
      expect(defaults.colorScheme).toBe('auto');
    });

    test('should parse an empty command line to the defaults', async () => {
      const argv = await parse();

      expect(argv).toMatchObject({ ...defaults, extraArguments: [] });
      expect(argv.diffMaxChanges).toBeUndefined();
      expect(argv.diffMaxLineLength).toBeUndefined();
      expect(argv.diffTooBigMessage).toBeUndefined();
      expect(argv.srcPrefix).toBeUndefined();
      expect(argv.dstPrefix).toBeUndefined();
      expect(argv.diffy).toBeUndefined();
      expect(argv.file).toBeUndefined();
      expect(argv.htmlWrapperTemplate).toBeUndefined();
      expect(argv.title).toBeUndefined();
      expect(argv.maxFileDiffLines).toBeUndefined();
    });

    test('should keep the file viewer off by default', () => {
      expect(defaults.fileViewer).toBe(false);
    });
  });

  describe('options with values', () => {
    test.each([
      ['style', '--style', 's', 'side', 'side'],
      ['diffStyle', '--diffStyle', 'd', 'char', 'char'],
      ['matching', '--matching', 'lm', 'words', 'words'],
      ['matchWordsThreshold', '--matchWordsThreshold', 'lmt', '0.5', 0.5],
      ['matchingMaxComparisons', '--matchingMaxComparisons', 'lmm', '10', 10],
      ['colorScheme', '--colorScheme', 'cs', 'dark', 'dark'],
      ['summary', '--summary', 'su', 'open', 'open'],
      ['format', '--format', 'f', 'json', 'json'],
      ['input', '--input', 'i', 'stdin', 'stdin'],
      ['output', '--output', 'o', 'stdout', 'stdout'],
      ['diffy', '--diffy', 'u', 'print', 'print'],
      ['file', '--file', 'F', 'out.html', 'out.html'],
      ['htmlWrapperTemplate', '--htmlWrapperTemplate', 'hwt', 'tpl.html', 'tpl.html'],
      ['title', '--title', 't', 'My diff', 'My diff'],
    ])('should parse %s from its name and alias', async (key, flag, alias, value, expected) => {
      const prefix = alias.length === 1 ? '-' : '--';

      expect((await parse(flag, value))[key as keyof Argv]).toStrictEqual(expected);
      expect((await parse(`${prefix}${alias}`, value))[key as keyof Argv]).toStrictEqual(expected);
    });

    test.each([
      ['maxLineSizeInBlockForComparison', '20', 20],
      ['maxLineLengthHighlight', '30', 30],
      ['diffMaxChanges', '5', 5],
      ['diffMaxLineLength', '40', 40],
      ['diffTooBigMessage', 'Too big', 'Too big'],
      ['srcPrefix', 'SRC/', 'SRC/'],
      ['dstPrefix', 'DST/', 'DST/'],
      ['maxFileDiffLines', '5000', 5000],
      ['maxFileDiffLines', '0', 0],
    ])('should parse --%s', async (key, value, expected) => {
      expect((await parse(`--${key}`, value))[key as keyof Argv]).toStrictEqual(expected);
    });
  });

  describe('boolean options', () => {
    const value = async (key: string, ...args: string[]): Promise<unknown> => (await parse(...args))[key as keyof Argv];

    test.each([
      ['wrapLines', false],
      ['fileContentToggle', true],
      ['synchronisedScroll', true],
      ['highlightCode', true],
      ['highlightMultiline', true],
      ['stickyFileHeaders', true],
      ['fileListToggle', true],
      ['renderNothingWhenEmpty', false],
      ['showInvisibles', false],
      ['fileViewer', false],
    ])('should parse --%s in every form', async (key, byDefault) => {
      expect(await value(key)).toBe(byDefault);
      expect(await value(key, `--${key}`)).toBe(true);
      expect(await value(key, `--${key}`, 'true')).toBe(true);
      expect(await value(key, `--${key}`, 'false')).toBe(false);
      expect(await value(key, `--no-${key}`)).toBe(false);
    });

    test.each([
      ['wrapLines', 'wl'],
      ['fileContentToggle', 'fct'],
      ['synchronisedScroll', 'sc'],
      ['highlightCode', 'hc'],
      ['highlightMultiline', 'hm'],
      ['stickyFileHeaders', 'sfh'],
      ['fileListToggle', 'flt'],
      ['showInvisibles', 'si'],
      ['fileViewer', 'fv'],
    ])('should parse --%s from its alias --%s', async (key, alias) => {
      expect(await value(key, `--${alias}`)).toBe(true);
      expect(await value(key, `--${alias}`, 'false')).toBe(false);
      expect(await value(key, `--no-${alias}`)).toBe(false);
    });
  });

  describe('--maxFileDiffLines', () => {
    test.each(['-1', '1.5', 'many', String(Number.MAX_SAFE_INTEGER + 2)])('should reject %s', value => {
      expect(() => parseMaxFileDiffLines(Number(value))).toThrow(
        `Invalid --maxFileDiffLines value '${Number(value)}', expected a nonnegative integer`,
      );
    });
  });

  describe('repeatable key=value options', () => {
    test('should parse repeated --highlightLanguage values', async () => {
      const argv = await parse('--highlightLanguage', 'tpl=html', '--hl', 'conf=ini');

      expect(argv.highlightLanguage).toStrictEqual([
        ['tpl', 'html'],
        ['conf', 'ini'],
      ]);
    });

    test('should parse several --rawTemplate values after one flag and keep `=` in paths', async () => {
      const argv = await parse('--rawTemplate', 'tag-file-changed=a.mustache', 'generic-line=dir/x=y.mustache', '--');

      expect(argv.rawTemplate).toStrictEqual([
        ['tag-file-changed', 'a.mustache'],
        ['generic-line', 'dir/x=y.mustache'],
      ]);
      expect((await parse('--rt', 'generic-line=b')).rawTemplate).toStrictEqual([['generic-line', 'b']]);
    });

    test.each(['tpl', '=html', 'tpl='])('should reject the malformed pair `%s`', value => {
      expect(() => parseKeyValuePairs('highlightLanguage', '<extension or name>=<language>')([value])).toThrow(
        `Invalid --highlightLanguage value '${value}', expected <extension or name>=<language>`,
      );
    });
  });

  describe('version', () => {
    // yargs 18 would read the package.json above the node_modules folder that holds yargs, which is the
    // consumer's project when the CLI is installed as a dependency.
    test('should report the version of the CLI package', () => {
      const packageJson = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));

      expect(cliVersion()).toBe(packageJson.version);
    });
  });

  describe('positional arguments', () => {
    test('should keep the arguments after `--` for the diff command', async () => {
      const argv = await parse('-s', 'side', '--', '-M', 'HEAD~1', '--', 'src');

      expect(argv.extraArguments).toStrictEqual(['-M', 'HEAD~1', '--', 'src']);
    });

    test('should keep arguments without `--` for the diff command when a shell drops it', async () => {
      const argv = await parse('-i', 'file', 'patch.diff');

      expect(argv.extraArguments).toStrictEqual(['patch.diff']);
    });

    test('should keep arguments before and after `--` in order', async () => {
      const argv = await parse('-s', 'side', 'HEAD~1', '--', '-M');

      expect(argv.style).toBe('side');
      expect(argv.extraArguments).toStrictEqual(['HEAD~1', '-M']);
    });

    test('should parse several files to ignore', async () => {
      const argv = await parse('--ig', 'package-lock.json', 'yarn.lock');

      expect(argv.ignore).toStrictEqual(['package-lock.json', 'yarn.lock']);
    });
  });
});
