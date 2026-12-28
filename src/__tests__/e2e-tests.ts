/**
 * End-to-end tests of the built CLI (`bin/diff2html.js` -> `lib/`), run as a subprocess.
 * `npm run validate` builds before testing; run `npm run build` first when running these alone.
 */
import { spawnSync, SpawnSyncReturns } from 'child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { fileURLToPath } from 'url';

import { afterAll, beforeAll, describe, expect, test } from 'vitest';

const projectDir = fileURLToPath(new URL('../..', import.meta.url));
const bin = join(projectDir, 'bin', 'diff2html.js');
const fixturePath = (name: string): string => fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));
const packageVersion: string = JSON.parse(readFileSync(join(projectDir, 'package.json'), 'utf8')).version;

let workDir: string;
let repoDir: string;

type RunOptions = { input?: string; cwd?: string; env?: NodeJS.ProcessEnv };

function run(args: string[], { input, cwd, env }: RunOptions = {}): SpawnSyncReturns<string> {
  return spawnSync(process.execPath, [bin, ...args], {
    cwd: cwd ?? workDir,
    input,
    encoding: 'utf8',
    env: { ...process.env, ...env },
    maxBuffer: 64 * 1024 * 1024,
  });
}

/** Renders a fixture to stdout and returns the page, failing on a non-zero exit. */
function render(args: string[], fixture = 'mixed.diff'): string {
  const result = run(['-i', 'file', '-o', 'stdout', ...args, '--', fixturePath(fixture)]);
  expect(result.stderr).toBe('');
  expect(result.status).toBe(0);
  return result.stdout;
}

function diffBody(html: string): string {
  const match = /<div id="diff">([\S\s]*)<\/div>\s*<\/body>/.exec(html);
  if (match === null) throw new Error('Diff body not found');
  return match[1];
}

function pageScript(html: string): string {
  const scripts = [...html.matchAll(/<script>([\S\s]*?)<\/script>/g)];
  return scripts[scripts.length - 1][1];
}

function git(...args: string[]): void {
  const result = spawnSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], {
    cwd: repoDir,
    encoding: 'utf8',
  });
  if (result.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${result.stderr}`);
}

beforeAll(() => {
  if (!existsSync(join(projectDir, 'lib', 'main.js'))) {
    throw new Error('The CLI is not built: run `npm run build` before the end-to-end tests.');
  }
  workDir = mkdtempSync(join(tmpdir(), 'diff2html-cli-e2e-'));

  repoDir = join(workDir, 'repo');
  mkdirSync(repoDir);
  git('init', '-q');
  writeFileSync(join(repoDir, 'kept.txt'), 'one\n');
  writeFileSync(join(repoDir, 'ignored.lock'), 'v1\n');
  git('add', '-A');
  git('commit', '-q', '-m', 'first');
  writeFileSync(join(repoDir, 'kept.txt'), 'one\ntwo\n');
  writeFileSync(join(repoDir, 'ignored.lock'), 'v2\n');
  git('commit', '-q', '-am', 'second');
  writeFileSync(join(repoDir, 'kept.txt'), 'one\ntwo\nthree (uncommitted)\n');
});

afterAll(() => {
  rmSync(workDir, { recursive: true, force: true });
});

describe('diff2html CLI', () => {
  describe('information', () => {
    test.each([['--version'], ['-v']])('should print the version with %s', flag => {
      const result = run([flag]);

      expect(result.status).toBe(0);
      expect(result.stdout.trim()).toBe(packageVersion);
    });

    test.each([['--help'], ['-h'], ['-?']])('should print the grouped help with %s', flag => {
      const result = run([flag]);

      expect(result.status).toBe(0);
      expect(result.stdout).toContain('Usage: diff2html [options] [--] [diff args]');
      for (const group of ['Diff rendering:', 'HTML page:', 'Input and output:']) {
        expect(result.stdout).toContain(group);
      }
      for (const option of [
        '--wrapLines',
        '--highlightMultiline',
        '--srcPrefix',
        '--dstPrefix',
        '--diffTooBigMessage',
        '--stickyFileHeaders',
        '--fileListToggle',
        '--highlightLanguage',
        '--rawTemplate',
      ]) {
        expect(result.stdout).toContain(option);
      }
    });
  });

  describe('invalid arguments', () => {
    test.each([
      [['--style', 'diagonal'], 'Invalid values:'],
      [['--colorScheme', 'blue'], 'Invalid values:'],
      [['--summary', 'maybe'], 'Invalid values:'],
      [['--diffy', 'email'], 'Invalid values:'],
      [['--not-an-option'], 'Unknown argument'],
      [
        ['--highlightLanguage', 'tpl'],
        "Invalid --highlightLanguage value 'tpl', expected <extension or name>=<language>",
      ],
      [['--rawTemplate', '=x.mustache'], "Invalid --rawTemplate value '=x.mustache', expected <template name>=<file>"],
      [['--rawTemplate', 'tag-file-chnged=x.mustache'], "Unknown --rawTemplate name 'tag-file-chnged'"],
    ])('should reject %j with exit code 1', (args, message) => {
      const result = run(['-i', 'file', ...args, '--', fixturePath('mixed.diff')]);

      expect(result.status).toBe(1);
      expect(result.stderr).toContain(message);
      expect(result.stdout).toBe('');
    });
  });

  describe('input', () => {
    test('should read a diff file', () => {
      expect(diffBody(render([]))).toContain('renamed.txt');
    });

    test('should read a diff file given without `--`, as PowerShell passes it', () => {
      const result = run(['-i', 'file', '-o', 'stdout', fixturePath('mixed.diff')]);

      expect(result.stderr).toBe('');
      expect(result.status).toBe(0);
      expect(diffBody(result.stdout)).toContain('renamed.txt');
    });

    test('should read the diff from stdin', () => {
      const result = run(['-i', 'stdin', '-o', 'stdout', '-f', 'json'], {
        input: readFileSync(fixturePath('noeol.diff')),
      });

      expect(result.status).toBe(0);
      expect(JSON.parse(result.stdout)[0].newName).toBe('noeol.txt');
    });

    test('should diff the working tree against HEAD by default', () => {
      const result = run(['-o', 'stdout', '-f', 'json'], { cwd: repoDir });
      const files = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(files.map((file: { newName: string }) => file.newName)).toStrictEqual(['kept.txt']);
      expect(files[0].blocks[0].lines.at(-1).content).toBe('+three (uncommitted)');
    });

    test('should pass the arguments after `--` to git diff', () => {
      const result = run(['-o', 'stdout', '-f', 'json', '--', 'HEAD~1', 'HEAD'], { cwd: repoDir });

      expect(JSON.parse(result.stdout).map((file: { newName: string }) => file.newName)).toStrictEqual([
        'ignored.lock',
        'kept.txt',
      ]);
    });

    test('should exclude the files given to --ignore', () => {
      const result = run(['-o', 'stdout', '-f', 'json', '--ig', 'ignored.lock', '--', 'HEAD~1', 'HEAD'], {
        cwd: repoDir,
      });

      expect(JSON.parse(result.stdout).map((file: { newName: string }) => file.newName)).toStrictEqual(['kept.txt']);
    });

    test('should render a git diff larger than 1 MiB in full', () => {
      const lineCount = 60000;
      writeFileSync(join(workDir, 'empty.txt'), '');
      writeFileSync(
        join(workDir, 'big.txt'),
        Array.from({ length: lineCount }, (_, i) => `line ${i} of a file whose diff is larger than 1 MiB\n`).join(''),
      );

      // --no-index makes git diff exit with code 1 when the files differ.
      const result = run(['-o', 'stdout', '-f', 'json', '--', '--no-index', 'empty.txt', 'big.txt']);

      expect(result.stderr).toBe('');
      expect(result.status).toBe(0);
      expect(JSON.parse(result.stdout)[0].addedLines).toBe(lineCount);
    });

    test('should fail with exit code 1 and the git error when git diff fails', () => {
      const result = run(['-o', 'stdout', '--', 'not-a-revision'], { cwd: repoDir, env: { LC_ALL: 'C' } });

      expect(result.status).toBe(1);
      expect(result.stderr).toContain(
        "Error: 'git diff --no-color not-a-revision' exited with code 128: fatal: ambiguous argument 'not-a-revision'",
      );
      expect(result.stdout).toBe('');
    });

    test('should fail without the option reference of git diff when not in a git repository', () => {
      const result = run(['-o', 'stdout'], { env: { LC_ALL: 'C', GIT_CEILING_DIRECTORIES: tmpdir() } });

      expect(result.status).toBe(1);
      expect(result.stderr).toContain("Error: 'git diff --no-color -M -C HEAD' exited with code 129: ");
      expect(result.stderr.trimEnd().split('\n').length).toBeLessThan(5);
      expect(result.stdout).toBe('');
    });

    describe('when comparing two files with --no-index', () => {
      const compare = (newFile: string): SpawnSyncReturns<string> => {
        writeFileSync(join(workDir, 'old.txt'), 'one\n');
        writeFileSync(join(workDir, 'new.txt'), 'two\n');
        return run(['-o', 'stdout', '-f', 'json', '--', '--no-index', 'old.txt', newFile], { env: { LC_ALL: 'C' } });
      };

      test('should render the differences when the files differ', () => {
        const result = compare('new.txt');

        expect(result.stderr).toBe('');
        expect(result.status).toBe(0);
        expect(JSON.parse(result.stdout)[0]).toMatchObject({ deletedLines: 1, addedLines: 1 });
      });

      test('should fail with exit code 1 and the git error when a file is missing', () => {
        const result = compare('missing.txt');

        expect(result.status).toBe(1);
        expect(result.stderr).toContain("exited with code 1: error: Could not access 'missing.txt'");
        expect(result.stdout).toBe('');
      });
    });

    test('should fail with exit code 3 when the diff is empty', () => {
      const result = run(['-i', 'stdin', '-o', 'stdout'], { input: '' });

      expect(result.status).toBe(3);
      expect(result.stderr).toBe('The input is empty. Try again.\n');
    });

    test('should render an empty diff with --renderNothingWhenEmpty', () => {
      const result = run(['-i', 'stdin', '-o', 'stdout', '--renderNothingWhenEmpty'], { input: '' });

      expect(result.status).toBe(0);
      expect(diffBody(result.stdout)).not.toContain('d2h-file-wrapper');
    });
  });

  describe('output', () => {
    test('should write the page to the --file path', () => {
      const output = join(workDir, 'out.html');

      const result = run(['-i', 'file', '-F', output, '--', fixturePath('mixed.diff')]);

      expect(result.status).toBe(0);
      expect(result.stdout).toBe('');
      expect(readFileSync(output, 'utf8')).toContain('<div id="diff">');
    });

    test('should print JSON', () => {
      const files = JSON.parse(render(['-f', 'json']));

      expect(files).toHaveLength(14);
      expect(files.find((file: { isRename?: boolean }) => file.isRename).oldName).toBe('tobe-renamed.txt');
    });

    // The opener runs detached, so the browser may start after the CLI exits.
    async function waitForFile(filePath: string, timeoutMs = 10000): Promise<string> {
      const deadline = Date.now() + timeoutMs;
      while (!existsSync(filePath) || readFileSync(filePath, 'utf8') === '') {
        if (Date.now() > deadline) throw new Error(`${filePath} was not written in ${timeoutMs}ms`);
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      return readFileSync(filePath, 'utf8');
    }

    // Stubbing the browser relies on xdg-open reading $BROWSER, so this test only runs on Linux.
    const linuxTest = process.platform === 'linux' ? test : test.skip;

    linuxTest('should open the preview in the browser', async () => {
      const previewDir = join(workDir, 'preview');
      const browserLog = join(workDir, 'browser.log');
      const browser = join(workDir, 'fake-browser');
      mkdirSync(previewDir);
      writeFileSync(browser, '#!/bin/sh\necho "$@" >> "$FAKE_BROWSER_LOG"\n');
      chmodSync(browser, 0o755);

      const result = run(['-i', 'file', '-f', 'json', '--', fixturePath('noeol.diff')], {
        env: {
          TMPDIR: previewDir,
          BROWSER: browser,
          FAKE_BROWSER_LOG: browserLog,
          DISPLAY: '',
          WAYLAND_DISPLAY: '',
          XDG_CURRENT_DESKTOP: '',
        },
      });

      expect(result.status).toBe(0);
      expect(JSON.parse(readFileSync(join(previewDir, 'diff.json'), 'utf8'))[0].newName).toBe('noeol.txt');
      expect((await waitForFile(browserLog)).trim()).toBe(join(previewDir, 'diff.json'));
    });
  });

  describe('templates', () => {
    test('should fail with exit code 4 when the wrapper template is missing', () => {
      const result = run(['-i', 'file', '-o', 'stdout', '--hwt', 'missing.html', '--', fixturePath('noeol.diff')]);

      expect(result.status).toBe(4);
      expect(result.stderr).toBe("Error: Template ('missing.html') not found!\n");
    });

    test('should fail with exit code 4 when a raw template is missing', () => {
      const result = run(['-i', 'file', '-o', 'stdout', '--rt', 'generic-line=nope', '--', fixturePath('noeol.diff')]);

      expect(result.status).toBe(4);
      expect(result.stderr).toBe("Error: Raw template 'generic-line' ('nope') not found!\n");
    });

    test('should use a custom wrapper template', () => {
      const template = join(workDir, 'custom.html');
      writeFileSync(template, '<main><!--diff2html-title--><!--diff2html-diff--></main>');

      const html = render(['--hwt', template, '-t', 'Custom']);

      expect(html.startsWith('<main>Custom')).toBe(true);
      expect(html).toContain('d2h-file-wrapper');
    });

    test('should warn on stderr when a custom template cannot apply an option', () => {
      const template = join(workDir, 'legacy.html');
      writeFileSync(template, '<!--diff2html-js-ui--><script>new Diff2HtmlUI(t);</script><!--diff2html-diff-->');

      const result = run(['-i', 'file', '-o', 'stdout', '--hwt', template, '--no-hm', '--', fixturePath('noeol.diff')]);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe(
        "The HTML template has no '/*diff2html-ui-config*/' placeholder, so --no-highlightMultiline is ignored.\n",
      );
    });
  });

  describe('every option changes the page', () => {
    const defaultPage = (fixture = 'mixed.diff'): string => render([], fixture);

    test.each<[string, string[], string]>([
      ['--style side', ['-s', 'side'], 'mixed.diff'],
      ['--diffStyle char', ['-d', 'char'], 'mixed.diff'],
      ['--matching lines', ['--lm', 'lines'], 'multiline.diff'],
      ['--matching words', ['--lm', 'words'], 'multiline.diff'],
      ['--maxLineLengthHighlight', ['--maxLineLengthHighlight', '5'], 'mixed.diff'],
      ['--wrapLines', ['--wl'], 'long-lines.diff'],
      ['--summary hidden', ['--su', 'hidden'], 'mixed.diff'],
      ['--diffMaxChanges', ['--diffMaxChanges', '1'], 'mixed.diff'],
      ['--diffMaxLineLength', ['--diffMaxLineLength', '50'], 'long-lines.diff'],
      ['--srcPrefix/--dstPrefix', ['--srcPrefix', 'SRC/', '--dstPrefix', 'DST/'], 'prefixed.diff'],
    ])('should change the rendered diff with %s', (_, args, fixture) => {
      expect(diffBody(render(args, fixture))).not.toBe(diffBody(defaultPage(fixture)));
    });

    test('should tune word matching with --matchWordsThreshold', () => {
      const body = (threshold: string): string =>
        diffBody(render(['--lm', 'words', '--lmt', threshold], 'multiline.diff'));

      expect(body('0')).not.toBe(body('1'));
    });

    test.each([
      ['--matchingMaxComparisons', '--lmm'],
      ['--maxLineSizeInBlockForComparison', '--maxLineSizeInBlockForComparison'],
    ])('should limit line matching with %s', (_, flag) => {
      const body = (args: string[]): string => diffBody(render(['--lm', 'lines', ...args], 'multiline.diff'));

      expect(body([flag, '0'])).not.toBe(body([]));
    });

    test('should replace the message of files that are too big', () => {
      const body = diffBody(render(['--diffMaxChanges', '1', '--diffTooBigMessage', 'Too large, open locally']));

      expect(body).toContain('Too large, open locally');
      expect(body).not.toContain('Diff too big to be displayed');
    });

    test('should replace templates with --rawTemplate', () => {
      const template = join(workDir, 'line.mustache');
      writeFileSync(template, '<tr><td class="custom-line">{{{content}}}</td></tr>');

      expect(diffBody(render(['--rt', `generic-line=${template}`], 'noeol.diff'))).toContain('class="custom-line"');
    });

    test.each<[string, string[], RegExp, boolean]>([
      ['--summary open', ['--su', 'open'], /fileListToggle\(true\)/, true],
      ['--no-fileListToggle', ['--no-flt'], /fileListToggle\(/, false],
      ['--no-fileContentToggle', ['--no-fct'], /fileContentToggle\(\)/, false],
      ['--no-synchronisedScroll', ['--no-sc'], /synchronisedScroll\(\)/, false],
      ['--no-highlightCode', ['--no-hc'], /highlightCode\(\)/, false],
      ['--no-stickyFileHeaders', ['--no-sfh'], /stickyFileHeaders\(\)/, false],
      ['--no-highlightMultiline', ['--no-hm'], /{highlightMultiline: false}/, true],
      ['--highlightLanguage', ['--hl', 'txt=ini'], /highlightLanguages: new Map\(\[\["txt","ini"]]\)/, true],
    ])('should change the page script with %s', (_, args, pattern, present) => {
      expect(pattern.test(pageScript(defaultPage()))).toBe(!present);
      expect(pattern.test(pageScript(render(args)))).toBe(present);
    });

    test.each([
      ['light', 'd2h-light-color-scheme', 1],
      ['dark', 'd2h-dark-color-scheme', 1],
      ['auto', 'd2h-auto-color-scheme', 2],
    ])('should apply the %s color scheme', (scheme, wrapperClass, stylesheets) => {
      const html = render(['--cs', scheme]);

      expect(diffBody(html)).toContain(wrapperClass);
      expect(html.match(/highlight\.js\/11\.12\.0\/styles\//g)).toHaveLength(stylesheets);
    });

    test('should use the auto color scheme by default', () => {
      expect(diffBody(defaultPage())).toContain('d2h-auto-color-scheme');
    });

    test('should set the title and header with --title', () => {
      const html = render(['-t', 'Release 5.0']);

      expect(html).toContain('<title>Release 5.0</title>');
      expect(html).toContain('<h1>Release 5.0</h1>');
    });
  });
});
