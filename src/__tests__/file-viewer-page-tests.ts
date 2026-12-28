import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';

import { afterEach, describe, expect, test } from 'vitest';
import { JSDOM } from 'jsdom';

import { getOutput } from '../cli';
import { parseArgv } from '../configuration';
import { Argv, defaults } from '../yargs';

const fixture = (name: string): string =>
  readFileSync(fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url)), 'utf8');

const openPages: JSDOM[] = [];

afterEach(() => {
  openPages.splice(0).forEach(page => page.window.close());
});

/** Renders the page like the CLI and loads it with its scripts, the way a browser would open the file. */
async function openPage(overrides: Partial<Argv>, input = fixture('mixed.diff')): Promise<Document> {
  const [diff2htmlOptions, configuration] = parseArgv({ ...defaults, extraArguments: [], ...overrides });
  const page = new JSDOM(getOutput(diff2htmlOptions, configuration, input), { runScripts: 'dangerously' });
  openPages.push(page);
  if (page.window.document.readyState !== 'complete') {
    await new Promise(resolve => page.window.addEventListener('load', resolve));
  }
  return page.window.document;
}

const listedFiles = (document: Document): string[] =>
  Array.from(document.querySelectorAll('.d2h-file-viewer-files .d2h-file-name'), link => link.textContent ?? '');

const shownFiles = (document: Document): string[] =>
  Array.from(
    document.querySelectorAll('.d2h-file-viewer-body .d2h-file-header .d2h-file-name'),
    name => name.textContent?.trim() ?? '',
  );

describe('page with --highlightLanguage', () => {
  const change = (file: string): string => `--- a/${file}\n+++ b/${file}\n@@ -1 +1 @@\n-old\n+new\n`;

  test.each([
    ['main.tpl', 'tpl', 'html'],
    ['Jenkinsfile', 'jenkinsfile', 'groovy'],
    ['ci/Jenkinsfile', 'Jenkinsfile', 'groovy'],
    ['.bashrc', 'bashrc', 'bash'],
  ])('should highlight %s with %s=%s', async (file, name, language) => {
    for (const fileViewer of [false, true]) {
      const document = await openPage({ fileViewer, highlightLanguage: [[name, language]] }, change(file));

      expect(document.querySelectorAll(`.d2h-code-line-ctn.${language}`)).toHaveLength(2);
    }
  });
});

describe('file viewer page', () => {
  test('should list every file and show only the first one', async () => {
    const document = await openPage({ fileViewer: true });
    const files = listedFiles(document);

    expect(files.length).toBeGreaterThan(1);
    expect(shownFiles(document)).toHaveLength(1);
    expect(document.querySelectorAll('.d2h-file-viewer-body .d2h-file-wrapper')).toHaveLength(1);
  });

  test('should show the file picked from the list', async () => {
    const document = await openPage({ fileViewer: true });
    const links = document.querySelectorAll<HTMLAnchorElement>('.d2h-file-viewer-files .d2h-file-name');

    links[1].click();

    expect(shownFiles(document)).toStrictEqual([listedFiles(document)[1].trim()]);
  });

  test('should ask before rendering a file over --maxFileDiffLines', async () => {
    const document = await openPage({ fileViewer: true, maxFileDiffLines: 1 });

    expect(document.querySelector('.d2h-file-viewer-status')?.textContent).toContain('(limit: 1)');
    expect(document.querySelectorAll('.d2h-file-viewer-body .d2h-file-wrapper')).toHaveLength(0);
  });

  test('should follow the color scheme and --showInvisibles', async () => {
    const input = '--- a/notes.txt\n+++ b/notes.txt\n@@ -1 +1 @@\n-text\r\n+text\n';
    const document = await openPage(
      {
        fileViewer: true,
        colorScheme: 'dark' as Argv['colorScheme'],
        showInvisibles: true,
      },
      input,
    );

    expect(document.querySelector('.d2h-file-viewer')?.classList.contains('d2h-dark-color-scheme')).toBe(true);
    expect(document.querySelector('.d2h-file-viewer-body .d2h-invisible')?.textContent).toBe('␍');
  });
});
