import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { fileURLToPath } from 'url';

import { afterAll, afterEach, beforeAll, describe, expect, jest, test } from '@jest/globals';
import { parse } from 'diff2html';

import { getOutput } from '../cli';
import { parseArgv } from '../configuration';
import { Argv, defaults } from '../yargs';

const fixture = (name: string): string =>
  readFileSync(fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url)), 'utf8');

function render(overrides: Partial<Argv>, input = fixture('mixed.diff')): string {
  const [diff2htmlOptions, configuration] = parseArgv({ ...defaults, extraArguments: [], ...overrides });
  return getOutput(diff2htmlOptions, configuration, input);
}

/** The inline script of the page that drives Diff2HtmlUI: the last script, after the bundled library. */
function pageScript(html: string): string {
  const scripts = [...html.matchAll(/<script>([\S\s]*?)<\/script>/g)];
  if (scripts.length === 0) throw new Error('Page script not found');
  return scripts[scripts.length - 1][1].trim();
}

/** The rendered diff, without the inlined diff2html bundles that contain the same class names. */
function diffBody(html: string): string {
  const match = /<div id="diff">([\S\s]*)<\/div>\s*<\/body>/.exec(html);
  if (match === null) throw new Error('Diff body not found');
  return match[1];
}

let workDir: string;

beforeAll(() => {
  workDir = mkdtempSync(join(tmpdir(), 'diff2html-cli-output-'));
});

afterAll(() => {
  rmSync(workDir, { recursive: true, force: true });
});

afterEach(() => {
  process.exitCode = undefined;
  jest.restoreAllMocks();
});

describe('getOutput', () => {
  describe('html', () => {
    test('should fill every placeholder of the default template', () => {
      const html = render({});

      expect(html).not.toMatch(/<!--diff2html-|\/\/diff2html-|\/\*diff2html-/);
      expect(html).toContain('<title>Diff to HTML by rtfpessoa</title>');
      expect(html).toContain('<h1>Diff to HTML by <a href="https://github.com/rtfpessoa">rtfpessoa</a></h1>');
      expect(html).toContain('class="d2h-wrapper');
      expect(html).toContain('.d2h-wrapper{');
      expect(html).toContain('Diff2HtmlUI');
    });

    test('should apply the default page behavior', () => {
      expect(pageScript(render({}))).toBe(`document.addEventListener('DOMContentLoaded', () => {
        const targetElement = document.getElementById('diff');
        ${''}
        const diff2htmlUi = new Diff2HtmlUI(targetElement, undefined, {highlightMultiline: true});
        diff2htmlUi.fileListToggle(false);
        diff2htmlUi.fileContentToggle();
        diff2htmlUi.synchronisedScroll();
        diff2htmlUi.highlightCode();
        diff2htmlUi.stickyFileHeaders();
      });`);
    });

    test.each<[Partial<Argv>, string]>([
      [{ summary: 'open' }, 'diff2htmlUi.fileListToggle(true);'],
      [{ fileListToggle: false }, 'diff2htmlUi.fileListToggle('],
      [{ fileContentToggle: false }, 'diff2htmlUi.fileContentToggle();'],
      [{ synchronisedScroll: false }, 'diff2htmlUi.synchronisedScroll();'],
      [{ highlightCode: false }, 'diff2htmlUi.highlightCode();'],
      [{ stickyFileHeaders: false }, 'diff2htmlUi.stickyFileHeaders();'],
    ])('should change the page behavior for %j', (argv, call) => {
      const script = pageScript(render(argv));
      const enabled = argv.summary === 'open';

      expect(script.includes(call)).toBe(enabled);
    });

    test('should pass --no-highlightMultiline and --highlightLanguage to Diff2HtmlUI', () => {
      const script = pageScript(
        render({
          highlightMultiline: false,
          highlightLanguage: [
            ['tpl', 'html'],
            ['x', '</script><script>alert(1)'],
          ],
        }),
      );

      expect(script).toContain(
        '{highlightMultiline: false, highlightLanguages: new Map([["tpl","html"],["x","\\u003c/script>\\u003cscript>alert(1)"]])}',
      );
      expect(script).not.toContain('</script>');
    });

    test.each([
      ['light', ['github.min.css'], 'background-color: var(--d2h-bg-color);', 'd2h-light-color-scheme'],
      ['dark', ['github-dark.min.css'], 'background-color: rgb(13, 17, 23);', 'd2h-dark-color-scheme'],
      ['auto', ['github.min.css', 'github-dark.min.css'], 'prefers-color-scheme: dark', 'd2h-auto-color-scheme'],
    ] as const)('should style the %s color scheme', (colorScheme, sheets, style, wrapperClass) => {
      const html = render({ colorScheme: colorScheme as Argv['colorScheme'] });
      const links = [...html.matchAll(/highlight\.js\/11\.12\.0\/styles\/([\w.-]+)"/g)].map(match => match[1]);

      expect(links).toStrictEqual(sheets);
      expect(html).toContain(style);
      expect(html).toContain(wrapperClass);
    });

    test('should render side by side', () => {
      expect(diffBody(render({ style: 'side' }))).toContain('class="d2h-files-diff"');
      expect(diffBody(render({}))).not.toContain('d2h-files-diff');
    });

    test('should wrap lines in both styles', () => {
      expect(render({ wrapLines: true }, fixture('long-lines.diff'))).toContain('class="d2h-file-diff d2h-wrap-lines"');
      expect(render({ wrapLines: true, style: 'side' }, fixture('long-lines.diff'))).toContain(
        'class="d2h-files-diff d2h-wrap-lines"',
      );
      expect(render({}, fixture('long-lines.diff'))).not.toContain('class="d2h-file-diff d2h-wrap-lines"');
    });

    describe('--showInvisibles', () => {
      const controlCharacters = '--- a/notes.txt\n+++ b/notes.txt\n@@ -1 +1 @@\n-te\u0000xt\r\n+text\n';

      test('should mark control characters and a changed line ending', () => {
        const body = diffBody(render({ showInvisibles: true }, controlCharacters));

        expect(body).toContain('<span class="d2h-invisible">␀</span>');
        expect(body).toContain('<span class="d2h-invisible">␍</span>');
      });

      test('should leave them unmarked by default', () => {
        expect(diffBody(render({}, controlCharacters))).not.toContain('d2h-invisible');
      });
    });

    describe('--fileViewer', () => {
      const viewerCall = (html: string): string => {
        const match = /Diff2HtmlUI\.mountFileViewer\(targetElement, (.*)\);\s*return;/s.exec(pageScript(html));
        if (match === null) throw new Error('File viewer call not found');
        return match[1];
      };

      test('should mount the file viewer with the parsed diff instead of rendering every file', () => {
        const html = render({ fileViewer: true });

        expect(diffBody(html).trim()).toBe('');
        expect(viewerCall(html)).toContain('"newName":"renamed.txt"');
        expect(html).not.toMatch(/<!--diff2html-|\/\/diff2html-|\/\*diff2html-/);
      });

      test('should not mount the file viewer by default', () => {
        expect(pageScript(render({}))).not.toContain('mountFileViewer');
      });

      test('should pass the rendering and page options to the viewer', () => {
        const call = viewerCall(
          render({
            fileViewer: true,
            style: 'side',
            colorScheme: 'dark' as Argv['colorScheme'],
            showInvisibles: true,
            wrapLines: true,
            highlightCode: false,
            stickyFileHeaders: false,
            maxFileDiffLines: 500,
            diffTooBigMessage: 'Too big',
            highlightLanguage: [['tpl', 'html']],
          }),
        );

        for (const expected of [
          '"outputFormat":"side-by-side"',
          '"colorScheme":"dark"',
          '"showInvisibles":true',
          '"wrapLines":true',
          '"highlight":false',
          '"stickyFileHeaders":false',
          '"maxFileDiffLines":500',
          'diffTooBigMessage: () => "Too big"',
          'highlightLanguages: new Map([["tpl","html"]])',
        ]) {
          expect(call).toContain(expected);
        }
      });

      test('should embed --rawTemplate contents and escape script endings in the diff', () => {
        const templatePath = join(workDir, 'viewer-tag.mustache');
        writeFileSync(templatePath, '<span class="custom-tag">EDITED</span>');
        const input = '--- a/x.js\n+++ b/x.js\n@@ -1 +1 @@\n-a\n+"</script><script>alert(1)"\n';

        const html = render({ fileViewer: true, rawTemplate: [['tag-file-changed', templatePath]] }, input);

        expect(viewerCall(html)).toContain(
          '"tag-file-changed":"\\u003cspan class=\\"custom-tag\\">EDITED\\u003c/span>"',
        );
        expect(pageScript(html)).not.toContain('</script>');
      });

      test('should warn that --maxFileDiffLines needs --fileViewer', () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});

        render({ maxFileDiffLines: 10 });

        expect(warn).toHaveBeenCalledWith('--maxFileDiffLines only applies with --fileViewer, so it is ignored.');
      });
    });

    test('should hide the files summary', () => {
      expect(diffBody(render({ summary: 'hidden' }))).not.toContain('d2h-file-list-wrapper');
      expect(diffBody(render({}))).toContain('d2h-file-list-wrapper');
    });

    test('should show a custom message for files that are too big', () => {
      const html = render({ diffMaxChanges: 1, diffTooBigMessage: 'Skipped: too big' });

      expect(diffBody(html)).toContain('Skipped: too big');
      expect(diffBody(html)).not.toContain('Diff too big to be displayed');
      expect(diffBody(render({ diffMaxChanges: 1 }))).toContain('Diff too big to be displayed');
    });

    test('should set the page title and header', () => {
      const html = render({ title: 'Release notes' });

      expect(html).toContain('<title>Release notes</title>');
      expect(html).toContain('<h1>Release notes</h1>');
    });

    test('should replace diff2html templates with --rawTemplate files', () => {
      const templatePath = join(workDir, 'changed-tag.mustache');
      writeFileSync(templatePath, '<span class="d2h-tag custom-changed">EDITED</span>');

      const html = render({ rawTemplate: [['tag-file-changed', templatePath]] });

      expect(diffBody(html)).toContain('<span class="d2h-tag custom-changed">EDITED</span>');
      expect(diffBody(html)).not.toContain('d2h-changed-tag');
      expect(diffBody(render({}))).toContain('d2h-changed-tag');
    });

    test('should fail with exit code 4 when a --rawTemplate file does not exist', () => {
      const missing = join(workDir, 'missing.mustache');

      expect(() => render({ rawTemplate: [['generic-line', missing]] })).toThrow(
        `Raw template 'generic-line' ('${missing}') not found!`,
      );
      expect(process.exitCode).toBe(4);
    });

    test('should ignore --rawTemplate files when the output is json', () => {
      const missing = join(workDir, 'missing.mustache');

      const json = render({ format: 'json', rawTemplate: [['generic-line', missing]] });

      expect(json).toBe(
        JSON.stringify(parse(fixture('mixed.diff'), parseArgv({ ...defaults, extraArguments: [] })[0])),
      );
      expect(process.exitCode).toBeUndefined();
    });

    test('should fail with exit code 4 when the wrapper template does not exist', () => {
      const missing = join(workDir, 'missing.html');

      expect(() => render({ htmlWrapperTemplate: missing })).toThrow(`Template ('${missing}') not found!`);
      expect(process.exitCode).toBe(4);
    });

    describe('with a custom template', () => {
      const legacyTemplate = `<html><head><!--diff2html-css--><!--diff2html-js-ui--><script>
const diff2htmlUi = new Diff2HtmlUI(document.getElementById('diff'));
//diff2html-fileListToggle
//diff2html-highlightCode
</script></head><body><!--diff2html-header--><div id="diff"><!--diff2html-diff--></div></body></html>`;

      let templatePath: string;

      beforeAll(() => {
        templatePath = join(workDir, 'legacy.html');
        writeFileSync(templatePath, legacyTemplate);
      });

      test('should keep working without the new placeholders and without warnings by default', () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});

        const html = render({ htmlWrapperTemplate: templatePath });

        expect(html).toContain("new Diff2HtmlUI(document.getElementById('diff'));\ndiff2htmlUi.fileListToggle(false);");
        expect(html).toContain('diff2htmlUi.highlightCode();');
        expect(warn).not.toHaveBeenCalled();
      });

      test('should warn when --no-highlightMultiline cannot be applied', () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});

        render({ htmlWrapperTemplate: templatePath, highlightMultiline: false });

        expect(warn).toHaveBeenCalledWith(
          "The HTML template has no '/*diff2html-ui-config*/' placeholder, so --no-highlightMultiline is ignored.",
        );
      });

      test('should warn and render every file when --fileViewer cannot be applied', () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});

        const html = render({ htmlWrapperTemplate: templatePath, fileViewer: true });

        expect(warn).toHaveBeenCalledWith(
          "The HTML template has no '//diff2html-fileViewer' placeholder, so --fileViewer is ignored.",
        );
        expect(html).toContain('d2h-file-wrapper');
        expect(pageScript(html)).not.toContain('mountFileViewer');
      });

      test('should warn when --highlightLanguage cannot be applied', () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});

        render({ htmlWrapperTemplate: templatePath, highlightLanguage: [['tpl', 'html']] });

        expect(warn).toHaveBeenCalledWith(
          "The HTML template has no '/*diff2html-ui-config*/' placeholder, so --highlightLanguage is ignored.",
        );
      });
    });
  });

  describe('json', () => {
    test('should print the parsed diff', () => {
      const input = fixture('mixed.diff');

      expect(JSON.parse(render({ format: 'json' }, input))).toStrictEqual(JSON.parse(JSON.stringify(parse(input))));
    });

    test('should strip --srcPrefix and --dstPrefix from file names', () => {
      const names = (argv: Partial<Argv>): string[][] =>
        JSON.parse(render({ format: 'json', ...argv }, fixture('prefixed.diff'))).map(
          (file: { oldName: string; newName: string }) => [file.oldName, file.newName],
        );

      expect(names({})).toStrictEqual([
        ['SRC/app.js', 'DST/app.js'],
        ['SRC/noeol.txt', 'DST/noeol.txt'],
      ]);
      expect(names({ srcPrefix: 'SRC/', dstPrefix: 'DST/' })).toStrictEqual([
        ['app.js', 'app.js'],
        ['noeol.txt', 'noeol.txt'],
      ]);
    });
  });
});
