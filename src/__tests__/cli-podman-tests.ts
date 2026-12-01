import childProcess from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, expect, jest, test } from '@jest/globals';

import { put } from '../http-utils';

jest.mock('child_process');
jest.mock('clipboardy', () => {
  throw new Error('Podman should not load the clipboard adapter');
});
jest.mock('../http-utils', () => ({ put: jest.fn() }));
jest.mock('../logger', () => ({ print: jest.fn() }));
jest.mock('../utils', () => ({ writeFile: jest.fn() }));

const originalPlatform = process.platform;
const originalArch = process.arch;
const spawn = jest.mocked(childProcess.spawn);
const spawnSync = jest.mocked(childProcess.spawnSync);
const bundledOpener = require.resolve('open/xdg-open');
const url = 'https://diffy.org/diff/test';
const xselArgs = ['--clipboard', '--input'];

beforeEach(() => {
  Object.defineProperty(process, 'platform', { value: 'linux' });
  Object.defineProperty(process, 'arch', { value: 'x64' });
  jest.spyOn(os, 'release').mockReturnValue('5.15.153.1-microsoft-standard-WSL2');
  const { existsSync, statSync, readFileSync } = fs;
  const { access } = fs.promises;
  jest.spyOn(fs, 'existsSync').mockImplementation(file => file === '/run/.containerenv' || existsSync(file));
  jest.spyOn(fs, 'accessSync').mockReturnValue(undefined);
  jest.spyOn(fs, 'statSync').mockImplementation((file, options) => {
    if (file === '/.dockerenv') throw new Error('No Docker marker');
    return statSync(file, options);
  });
  jest.spyOn(fs, 'readFileSync').mockImplementation((file, options) => {
    return file === '/proc/self/cgroup' ? '0::/libpod-fixture' : readFileSync(file, options);
  });
  jest.spyOn(fs.promises, 'access').mockImplementation((file, mode) => {
    return file === '/etc/wsl.conf' ? Promise.reject(new Error('No WSL config')) : access(file, mode);
  });

  jest.mocked(put).mockResolvedValue({ id: 'test' });
});

afterEach(() => {
  Object.defineProperty(process, 'platform', { value: originalPlatform });
  Object.defineProperty(process, 'arch', { value: originalArch });
  jest.restoreAllMocks();
  jest.resetAllMocks();
});

test('uses the executable bundled opener and system xsel in Podman on WSL2', async () => {
  spawn.mockReturnValue({ unref: jest.fn() } as unknown as childProcess.ChildProcess);
  spawnSync.mockReturnValue({ pid: 1, output: [], status: 0, signal: null, stdout: '', stderr: '' });

  const cli = await import('../cli');
  const filePath = path.resolve(os.tmpdir(), 'diff.html');
  cli.preview('output', 'html');
  await cli.postToDiffy('input', 'browser');
  await cli.postToDiffy('input', 'pbcopy');

  expect(fs.accessSync).toHaveBeenCalledWith(bundledOpener, fs.constants.X_OK);
  expect(spawn.mock.calls.map(([command, args]) => [command, args])).toEqual([
    [bundledOpener, [filePath]],
    [bundledOpener, [url]],
  ]);
  expect(spawnSync).toHaveBeenCalledTimes(1);
  expect(spawnSync).toHaveBeenCalledWith('xsel', xselArgs, expect.objectContaining({ input: url }));
});

test('uses system xdg-open when the bundled opener is not executable in Podman on WSL2', async () => {
  spawn.mockReturnValue({ unref: jest.fn() } as unknown as childProcess.ChildProcess);
  jest.mocked(fs.accessSync).mockImplementation(() => {
    throw Object.assign(new Error('Bundled opener is not executable'), { code: 'EACCES' });
  });

  const cli = await import('../cli');
  const filePath = path.resolve(os.tmpdir(), 'diff.html');
  cli.preview('output', 'html');

  expect(fs.accessSync).toHaveBeenCalledWith(bundledOpener, fs.constants.X_OK);
  expect(spawn).toHaveBeenCalledTimes(1);
  expect(spawn).toHaveBeenCalledWith('xdg-open', [filePath], { detached: true, stdio: 'ignore' });
});

test('tries bundled xsel without falling back to Windows if the Linux clipboard fails', async () => {
  spawnSync.mockReturnValue({ pid: 1, output: [], status: 1, signal: null, stdout: '', stderr: '' });

  const cli = await import('../cli');
  await expect(cli.postToDiffy('input', 'pbcopy')).rejects.toThrow('xsel failed (exit 1)');
  const bundledXsel = path.resolve(path.dirname(require.resolve('clipboardy')), 'fallbacks', 'linux', 'xsel');
  expect(spawnSync.mock.calls.map(([command, args]) => [command, args])).toEqual([
    ['xsel', xselArgs],
    [bundledXsel, xselArgs],
  ]);
  expect(spawn).not.toHaveBeenCalled();
});
