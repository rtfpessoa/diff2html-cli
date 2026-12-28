# diff2html-cli

[![npm](https://img.shields.io/npm/v/diff2html-cli)](https://www.npmjs.com/package/diff2html-cli)
[![node](https://img.shields.io/node/v/diff2html-cli)](https://www.npmjs.com/package/diff2html-cli)
[![npm](https://img.shields.io/npm/l/diff2html-cli)](https://www.npmjs.com/package/diff2html-cli)
[![GitHub Actions](https://github.com/rtfpessoa/diff2html-cli/actions/workflows/release.yml/badge.svg)](https://github.com/rtfpessoa/diff2html-cli/actions/workflows/release.yml)

[![npm weekly downloads](https://img.shields.io/npm/dw/diff2html-cli)](https://www.npmjs.com/package/diff2html-cli)
[![npm monthly downloads](https://img.shields.io/npm/dm/diff2html-cli)](https://www.npmjs.com/package/diff2html-cli)
[![npm yearly downloads](https://img.shields.io/npm/dy/diff2html-cli)](https://www.npmjs.com/package/diff2html-cli)
[![npm downloads](https://img.shields.io/npm/dt/diff2html-cli)](https://www.npmjs.com/package/diff2html-cli)

Diff to Html generates pretty HTML diffs from unified and git diff output in your terminal

## Table of Contents

<!-- START doctoc generated TOC please keep comment here to allow auto update -->
<!-- DON'T EDIT THIS SECTION, INSTEAD RE-RUN doctoc TO UPDATE -->

- [Features](#features)
- [Online Example](#online-example)
- [Distributions](#distributions)
- [Setup](#setup)
- [Usage](#usage)
  - [Diff rendering](#diff-rendering)
  - [HTML page](#html-page)
  - [Input and output](#input-and-output)
  - [Exit Status Codes](#exit-status-codes)
  - [Custom HTML wrapper template](#custom-html-wrapper-template)
  - [Examples](#examples)
  - [Upgrading to 6.0](#upgrading-to-60)
- [Contribute](#contribute)
- [Developing](#developing)
- [License](#license)
- [Thanks](#thanks)

<!-- END doctoc generated TOC please keep comment here to allow auto update -->

## Features

- Unified diff and Git diff input

- `line-by-line` and `side-by-side` diff

- new and old line numbers

- inserted and removed lines

- GitHub like style

- Code syntax highlight

- Line similarity matching

## Online Example

> Go to [Diff2HTML](https://diff2html.xyz/)

## Distributions

- [NPM CLI](https://www.npmjs.org/package/diff2html-cli)
- [NPM / Node.js library [ES5 & ES6]](https://github.com/rtfpessoa/diff2html)
- [CDNJS](https://cdnjs.com/libraries/diff2html)
- [WebJar](http://www.webjars.org/)

## Setup

Requires Node.js 22.12 or newer. diff2html-cli is tested on Node.js 22, 24 and 26, the same versions as
[diff2html](https://github.com/rtfpessoa/diff2html).

```sh
npm install -g diff2html-cli
```

## Usage

Usage: diff2html [ flags and/or options ] [--] [git diff passthrough flags and options]

With `-i command` (the default), the CLI runs `git diff` with the arguments after `--`. Without any, it runs
`git diff -M -C HEAD`: every change since the last commit, staged or not, with rename and copy detection. Passing any
argument replaces these defaults, so `diff2html -- -M` compares the working tree with the index (plain `git diff`) and
`diff2html -- --cached` shows only staged changes.

Arguments that do not start with `-`, such as a revision or a file for `-i file`, also work without `--`
(`diff2html HEAD~1`, `diff2html -i file my.diff`). Git flags that start with `-` need `--` in front of them so they are
not read as diff2html options. PowerShell drops a bare `--`, so quote it there: `diff2html '--' -M HEAD~1`. Options that
take a list (`--ig`, `--hl`, `--rt`) use every following argument, so put revisions before them or after `--`. To give
git its own `--` before paths, use the leading form: `diff2html -- HEAD~1 -- src`.

Rendering and page options default to the [diff2html](https://github.com/rtfpessoa/diff2html#diff2html-configuration)
defaults, except `--colorScheme`, which defaults to `auto` so the page follows the system light or dark preference.
Boolean options accept `--option`, `--option true`, `--option false` and `--no-option`.

### Diff rendering

| flag  | alias                             | description                                                                                         | choices                  | default |
| ----- | --------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------ | ------- |
| -s    | --style                           | Output style                                                                                        | `line`, `side`           | `line`  |
| -d    | --diffStyle                       | Diff style                                                                                          | `word`, `char`           | `word`  |
| --wl  | --wrapLines                       | Wrap long lines instead of scrolling horizontally                                                   | `true`, `false`          | `false` |
| --si  | --showInvisibles                  | Mark invisible characters such as carriage returns and control characters                           | `true`, `false`          | `false` |
| --lm  | --matching                        | Diff line matching type                                                                             | `lines`, `words`, `none` | `none`  |
| --lmt | --matchWordsThreshold             | Diff line matching word threshold                                                                   | `[number]`               | `0.25`  |
| --lmm | --matchingMaxComparisons          | Diff line matching maximum line comparisons of a block of changes                                   | `[number]`               | `2500`  |
|       | --maxLineSizeInBlockForComparison | Maximum number of characters of the bigger line in a block to apply comparison                      | `[number]`               | `200`   |
|       | --maxLineLengthHighlight          | Maximum number of characters in a line to apply highlight                                           | `[number]`               | `10000` |
|       | --diffMaxChanges                  | Number of changed lines after which a file diff is deemed as too big and not displayed              | `[number]`               |         |
|       | --diffMaxLineLength               | Number of characters in a diff line after which a file diff is deemed as too big and not displayed  | `[number]`               |         |
|       | --diffTooBigMessage               | Message (HTML) shown instead of a file diff deemed too big                                          | `[string]`               |         |
|       | --renderNothingWhenEmpty          | Render nothing if the diff shows no change in its comparison                                        | `true`, `false`          | `false` |
|       | --srcPrefix                       | Prefix to remove from source (before) file paths, matching `git diff --src-prefix`                  | `[string]`               |         |
|       | --dstPrefix                       | Prefix to remove from destination (after) file paths, matching `git diff --dst-prefix`              | `[string]`               |         |
| --rt  | --rawTemplate                     | Replace a [diff2html template][templates] with the contents of a file: `<template name>=<file>` [1] | `[string]`               |         |

### HTML page

| flag  | alias                 | description                                                                            | choices                    | default  |
| ----- | --------------------- | -------------------------------------------------------------------------------------- | -------------------------- | -------- |
| --cs  | --colorScheme         | Color scheme                                                                           | `auto`, `dark`, `light`    | `auto`   |
| --su  | --summary             | Show files summary                                                                     | `closed`, `open`, `hidden` | `closed` |
| --flt | --fileListToggle      | Allow the files summary to be shown and hidden (when off, the summary is always shown) | `true`, `false`            | `true`   |
| --fct | --fileContentToggle   | Adds a viewed checkbox to toggle file content                                          | `true`, `false`            | `true`   |
| --sfh | --stickyFileHeaders   | Keep file headers visible while scrolling                                              | `true`, `false`            | `true`   |
| --sc  | --synchronisedScroll  | Synchronised horizontal scroll                                                         | `true`, `false`            | `true`   |
| --hc  | --highlightCode       | Highlight code                                                                         | `true`, `false`            | `true`   |
| --hm  | --highlightMultiline  | Highlight whole hunks so multi-line comments and strings keep their colors             | `true`, `false`            | `true`   |
| --hl  | --highlightLanguage   | Highlight files as a language: `<extension or name>=<language>` [1] [2]                | `[string]`                 |          |
| --fv  | --fileViewer          | Show one file at a time, picked from a file list, rendering it in the browser [3]      | `true`, `false`            | `false`  |
|       | --maxFileDiffLines    | Ask before rendering a file with more diff lines than this in the file viewer          | `[number]`                 |          |
| -t    | --title               | Page title and header (HTML) for `html` output                                         | `[string]`                 |          |
| --hwt | --htmlWrapperTemplate | Path to custom template to be rendered when using the `html` output format             | `[string]`                 |          |

### Input and output

| flag | alias     | description                                   | choices                      | default   |
| ---- | --------- | --------------------------------------------- | ---------------------------- | --------- |
| -f   | --format  | Output format                                 | `html`, `json`               | `html`    |
| -i   | --input   | Diff input source                             | `file`, `command`, `stdin`   | `command` |
| -o   | --output  | Output destination                            | `preview`, `stdout`          | `preview` |
| -u   | --diffy   | Upload to diffy.org                           | `browser`, `pbcopy`, `print` |           |
| -F   | --file    | Send output to file (overrides output option) | `[string]`                   |           |
| --ig | --ignore  | Ignore particular files from the diff         | `[string]`                   |           |
| -v   | --version | Show version number                           |                              |           |
| -h   | --help    | Show help                                     |                              |           |

[1] Repeat the option, or list several values after it, to set more than one.

[2] The page uses the diff2html bundle with the most common highlight.js languages, so `<language>` must be one of them.
A file without an extension goes by its whole name, such as `jenkinsfile`, and a dotfile by its name without the dot,
such as `bashrc`.

[3] The page embeds the parsed diff and renders only the selected file, so it stays fast on large diffs. `--summary` and
`--fileListToggle` do not apply, since the viewer always shows its own file list.

[templates]: https://github.com/rtfpessoa/diff2html/tree/master/src/templates

### Exit Status Codes

- :tada: 0: Success
- :dizzy_face: 1: Generic Error, including invalid arguments
- :cold_sweat: 3: Input diff is empty
- :cop: 4: Value of `--hwt | --htmlWrapperTemplate`, or a file given to `--rt | --rawTemplate`, is not a valid file

With `--renderNothingWhenEmpty`, an empty diff is not an error: the page is still written, without any files, and the
exit code is 0. Without it, an empty diff writes nothing and exits with 3, which scripts can use to detect "no
differences".

### Custom HTML wrapper template

The template is a very based on a simple replace of several placeholders as coded
https://github.com/rtfpessoa/diff2html-cli/blob/master/src/cli.ts

To provide a custom template you need to make sure you have the following comments and imports in your HTML, exactly as
they are here:

- Inside the `<head>` tag

```html
<!--diff2html-css-->
<!--diff2html-js-ui-->
<script>
  document.addEventListener('DOMContentLoaded', () => {
    const targetElement = document.getElementById('diff');
    //diff2html-fileViewer
    const diff2htmlUi = new Diff2HtmlUI(targetElement, undefined, {/*diff2html-ui-config*/});
    //diff2html-fileListToggle
    //diff2html-fileContentToggle
    //diff2html-synchronisedScroll
    //diff2html-highlightCode
    //diff2html-stickyFileHeaders
  });
</script>
```

- Inside the `<body>` tag

```html
<div id="diff">
  <!--diff2html-diff-->
</div>
```

`<!--diff2html-css-->` also adds the highlight.js theme for the selected color scheme. `<!--diff2html-title-->` and
`<!--diff2html-header-->` are replaced by the page title. Templates written for earlier versions, without
`{/*diff2html-ui-config*/}` and `//diff2html-stickyFileHeaders`, keep working: headers are not sticky and the CLI warns
when `--no-highlightMultiline` or `--highlightLanguage` cannot be applied. Without `//diff2html-fileViewer`, the CLI
warns and renders every file when `--fileViewer` is given.

### Examples

`diff2html -s line -f html -d word -i command -o preview -- -M HEAD~1`

- diff last commit, line by line, word comparison between lines, previewed in the browser and input from git diff
  command

`diff2html -i file -- my-file-diff.diff`

- reading the input from a file

`diff -u file1.txt file2.txt | diff2html -i stdin`

- reading diff from stdin

`diff2html -- -M`

- only the changes not staged yet (working tree vs index), like plain `git diff`

`diff2html -- --cached`

- only the staged changes

`diff2html -f json -o stdout -- -M HEAD~1`

- print json format to stdout

`diff2html -F my-pretty-diff.html -- -M HEAD~1`

- print to file

`diff2html -F my-pretty-diff.html --hwt my-custom-template.html -- -M HEAD~1`

- print to file using custom markup templates can include the following variables

`diff2html --ig package-lock.json --ig yarn.lock`

- Ignore `package-lock.json` and `yarn.lock` from the generated diff

`diff2html -s side --wl -- -M HEAD~1`

- side by side, wrapping long lines instead of scrolling

`diff2html --srcPrefix old/ --dstPrefix new/ -- --src-prefix=old/ --dst-prefix=new/ HEAD~1`

- show clean file names for a diff generated with custom prefixes

`diff2html --hl tpl=html --hl conf=ini -- -M HEAD~1`

- highlight `.tpl` files as HTML and `.conf` files as INI

`diff2html --hl jenkinsfile=groovy --hl bashrc=bash -- -M HEAD~1`

- highlight `Jenkinsfile` as Groovy and `.bashrc` as Bash

`diff2html --rt tag-file-changed=my-changed-tag.mustache -- -M HEAD~1`

- render the "changed" tag of each file with your own template

`diff2html --fv -- -M HEAD~1`

- show one file at a time, which keeps the page fast for large diffs

`diff2html --si -- -M HEAD~1`

- show carriage returns and other control characters, for example when only line endings changed

_NOTE_: notice the `--` in the examples

### Upgrading to 6.0

- Node.js 22.12 or newer is required.
- Defaults now follow diff2html: `--matchingMaxComparisons` is `2500` (was `1000`) and file headers are sticky (use
  `--no-stickyFileHeaders` to turn them off). `--colorScheme` stays `auto`.
- diff2html 3.5.0 renders `\ No newline at end of file` markers, decodes quoted file names (unicode, tabs) and no longer
  shows the signature of `git format-patch` output as a deleted line.
- Custom templates can opt in to the new page options with the `{/*diff2html-ui-config*/}` and
  `//diff2html-stickyFileHeaders` placeholders shown above.

## Contribute

This is a developer friendly project, all the contributions are welcome. To contribute just send a pull request with
your changes following the guidelines described in `CONTRIBUTING.md`. I will try to review them as soon as possible.

## Developing

Development needs Node.js 22.22.2 or newer (required by the lint and test tooling) and npm. `npm run validate` checks
formatting and lint, builds and runs all tests, including end-to-end tests of the built CLI.

Make some changes, `npm run build` and then `./bin/diff2html.js` 😉

## License

Copyright 2014-present Rodrigo Fernandes. Released under the terms of the MIT license.

## Thanks

This project is inspired in [pretty-diff](https://github.com/scottgonzalez/pretty-diff) by
[Scott González](https://github.com/scottgonzalez).

---
