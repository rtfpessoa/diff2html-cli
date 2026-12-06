import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

import fs from 'fs';
import os from 'os';
import path from 'path';

import clipboardy from 'clipboardy';
import open from 'open';
import { parse, html, Diff2HtmlConfig } from 'diff2html';

import { put } from './http-utils.js';
import * as log from './logger.js';
import { Configuration, InputType, DiffyType } from './types.js';
import * as utils from './utils.js';
import { ColorSchemeType } from 'diff2html/lib/types.js';
import { RawTemplates } from 'diff2html/lib/hoganjs-utils.js';

const defaultArgs = ['-M', '-C', 'HEAD'];

const lightGitHubTheme = `<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.12.0/styles/github.min.css" />`;
const darkGitHubTheme = `<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.12.0/styles/github-dark.min.css" />`;
const autoGitHubTheme = `<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.12.0/styles/github.min.css" media="screen and (prefers-color-scheme: light)" />
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.12.0/styles/github-dark.min.css" media="screen and (prefers-color-scheme: dark)" />`;

const lightBaseStyle = `<style>
body {
  background-color: var(--d2h-bg-color);
}
h1 {
  color: var(--d2h-light-color);
}
</style>`;

const darkBaseStyle = `<style>
body {
  background-color: rgb(13, 17, 23);
}
h1 {
  color: var(--d2h-dark-color);
}
</style>`;

const autoBaseStyle = `<style>
@media screen and (prefers-color-scheme: light) {
  body {
    background-color: var(--d2h-bg-color);
  }
  h1 {
    color: var(--d2h-light-color);
  }
}
@media screen and (prefers-color-scheme: dark) {
  body {
    background-color: rgb(13, 17, 23);
  }
  h1 {
    color: var(--d2h-dark-color);
  }
}
</style>`;

const colorSchemeStyles: Record<ColorSchemeType, { gitHubTheme: string; baseStyle: string }> = {
  [ColorSchemeType.LIGHT]: { gitHubTheme: lightGitHubTheme, baseStyle: lightBaseStyle },
  [ColorSchemeType.DARK]: { gitHubTheme: darkGitHubTheme, baseStyle: darkBaseStyle },
  [ColorSchemeType.AUTO]: { gitHubTheme: autoGitHubTheme, baseStyle: autoBaseStyle },
};

function generateGitDiffArgs(gitArgsArr: string[], ignore: string[]): string[] {
  const gitDiffArgs: string[] = ['diff'];

  if (!gitArgsArr.includes('--no-color')) gitDiffArgs.push('--no-color');

  if (gitArgsArr.length === 0) Array.prototype.push.apply(gitDiffArgs, defaultArgs);

  Array.prototype.push.apply(gitDiffArgs, gitArgsArr);

  if (ignore.length > 0) {
    if (!gitArgsArr.includes('--')) gitDiffArgs.push('--');
    Array.prototype.push.apply(
      gitDiffArgs,
      ignore.map(path => `:(exclude)${path}`),
    );
  }

  return gitDiffArgs;
}

function runGitDiff(gitArgsArr: string[], ignore: string[]): string {
  const gitDiffArgs = generateGitDiffArgs(gitArgsArr, ignore);
  return utils.execute('git', gitDiffArgs);
}

const uiConfigPlaceholder = '/*diff2html-ui-config*/';
const stickyFileHeadersPlaceholder = '//diff2html-stickyFileHeaders';

/**
 * Serializes a value as a JavaScript expression that is safe to inline in a `<script>` element.
 */
function toInlineScript(value: unknown): string {
  return JSON.stringify(value).replaceAll('<', '\\u003c');
}

/**
 * Builds the properties of the `Diff2HtmlUI` configuration object used by `highlightCode()`.
 */
function uiConfigProperties(config: Configuration): string {
  const properties = [`highlightMultiline: ${toInlineScript(config.highlightMultiline)}`];
  if (config.highlightLanguages.length > 0) {
    properties.push(`highlightLanguages: new Map(${toInlineScript(config.highlightLanguages)})`);
  }
  return properties.join(', ');
}

/**
 * Custom templates written before a placeholder existed keep working, but cannot apply what it controls.
 * Warn only when that changes the result the user asked for.
 */
function warnAboutMissingPlaceholders(template: string, config: Configuration): void {
  const missingUiConfig = !template.includes(uiConfigPlaceholder);
  if (missingUiConfig && !config.highlightMultiline) {
    log.warn(`The HTML template has no '${uiConfigPlaceholder}' placeholder, so --no-highlightMultiline is ignored.`);
  }
  if (missingUiConfig && config.highlightLanguages.length > 0) {
    log.warn(`The HTML template has no '${uiConfigPlaceholder}' placeholder, so --highlightLanguage is ignored.`);
  }
}

function prepareHTML(diffHTMLContent: string, config: Configuration, colorScheme?: ColorSchemeType): string {
  const template = utils.readFile(config.htmlWrapperTemplate);
  warnAboutMissingPlaceholders(template, config);

  const diff2htmlPath = path.join(path.dirname(require.resolve('diff2html')), '..');

  const cssFilePath = path.resolve(diff2htmlPath, 'bundles', 'css', 'diff2html.min.css');
  const cssContent = utils.readFile(cssFilePath);

  const jsUiFilePath = path.resolve(diff2htmlPath, 'bundles', 'js', 'diff2html-ui-slim.min.js');
  const jsUiContent = utils.readFile(jsUiFilePath);

  const pageTitle = config.pageTitle;
  const pageHeader = config.pageHeader;

  const gitHubTheme = colorSchemeStyles[colorScheme ?? ColorSchemeType.AUTO].gitHubTheme;
  const baseStyle = colorSchemeStyles[colorScheme ?? ColorSchemeType.AUTO].baseStyle;

  /* HACK:
   *   Replace needs to receive a function as the second argument to perform an exact replacement.
   *     This will avoid the replacements from https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/String/replace#Specifying_a_string_as_a_parameter
   */
  return [
    { searchValue: '<!--diff2html-title-->', replaceValue: pageTitle },
    {
      searchValue: '<!--diff2html-css-->',
      replaceValue: `${baseStyle}\n${gitHubTheme}\n<style>\n${cssContent}\n</style>`,
    },
    { searchValue: '<!--diff2html-js-ui-->', replaceValue: `<script>\n${jsUiContent}\n</script>` },
    { searchValue: uiConfigPlaceholder, replaceValue: uiConfigProperties(config) },
    {
      searchValue: '//diff2html-fileListToggle',
      replaceValue: config.fileListToggle ? `diff2htmlUi.fileListToggle(${config.showFilesOpen});` : '',
    },
    {
      searchValue: '//diff2html-fileContentToggle',
      replaceValue: config.fileContentToggle ? `diff2htmlUi.fileContentToggle();` : '',
    },
    {
      searchValue: '//diff2html-synchronisedScroll',
      replaceValue: config.synchronisedScroll ? `diff2htmlUi.synchronisedScroll();` : '',
    },
    {
      searchValue: '//diff2html-highlightCode',
      replaceValue: config.highlightCode ? `diff2htmlUi.highlightCode();` : '',
    },
    {
      searchValue: stickyFileHeadersPlaceholder,
      replaceValue: config.stickyFileHeaders ? `diff2htmlUi.stickyFileHeaders();` : '',
    },
    { searchValue: '<!--diff2html-header-->', replaceValue: pageHeader },
    { searchValue: '<!--diff2html-diff-->', replaceValue: diffHTMLContent },
  ].reduce(
    (previousValue, replacement) =>
      utils.replaceExactly(previousValue, replacement.searchValue, replacement.replaceValue),
    template,
  );
}

/**
 * Get unified diff input from type
 * @param inputType - a string `file`, `stdin`, or `command`
 * @param inputArgs - a string array
 * @param ignore    - a string array
 */
export async function getInput(inputType: InputType, inputArgs: string[], ignore: string[]): Promise<string> {
  switch (inputType) {
    case 'file':
      return utils.readFile(inputArgs[0]);

    case 'stdin':
      return utils.readStdin();

    case 'command':
      return runGitDiff(inputArgs, ignore);
  }
}

function readRawTemplates(templates: [string, string][]): RawTemplates | undefined {
  if (templates.length === 0) return undefined;

  return Object.fromEntries(
    templates.map(([name, templatePath]) => {
      if (!fs.existsSync(templatePath)) {
        process.exitCode = 4;
        throw new Error(`Raw template '${name}' ('${templatePath}') not found!`);
      }
      return [name, utils.readFile(templatePath)];
    }),
  );
}

export function getOutput(options: Diff2HtmlConfig, config: Configuration, input: string): string {
  if (config.htmlWrapperTemplate && !fs.existsSync(config.htmlWrapperTemplate)) {
    process.exitCode = 4;
    throw new Error(`Template ('${config.htmlWrapperTemplate}') not found!`);
  }

  const diffJson = parse(input, options);

  switch (config.formatType) {
    case 'html': {
      const rawTemplates = readRawTemplates(config.rawTemplates);
      const htmlContent = html(diffJson, { ...options, ...(rawTemplates && { rawTemplates }) });
      return prepareHTML(htmlContent, config, options.colorScheme);
    }
    case 'json': {
      return JSON.stringify(diffJson);
    }
  }
}

export async function preview(content: string, format: string): Promise<void> {
  const filename = `diff.${format}`;
  const filePath: string = path.resolve(os.tmpdir(), filename);
  utils.writeFile(filePath, content);
  await open(filePath, { wait: false });
}

type CreateDiffResponse = { id: string };

type ApiError = { error: string };

function isCreateDiffResponse(obj: unknown): obj is CreateDiffResponse {
  return (obj as CreateDiffResponse).id !== undefined;
}

function isApiError(obj: unknown): obj is ApiError {
  return (obj as ApiError).error !== undefined;
}

export async function postToDiffy(diff: string, diffyOutput: DiffyType): Promise<string> {
  const response = await put('https://diffy.org/api/diff/', { diff: diff });

  if (!isCreateDiffResponse(response)) {
    if (isApiError(response)) {
      throw new Error(response.error);
    } else {
      throw new Error(
        `Could not find 'id' of created diff in the response json.\nBody:\n\n${JSON.stringify(response, null, 2)}`,
      );
    }
  }

  const url = `https://diffy.org/diff/${response.id}`;

  log.print('Link powered by https://diffy.org');
  log.print(url);

  if (diffyOutput === 'browser') {
    await open(url);
  } else if (diffyOutput === 'pbcopy') {
    await clipboardy.write(url);
  }

  return url;
}
