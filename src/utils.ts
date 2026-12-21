import childProcess from 'child_process';
import fs from 'fs';

export function readFile(filePath: string): string {
  return fs.readFileSync(filePath, 'utf8');
}

export function readStdin(): Promise<string> {
  return new Promise<string>((resolve): void => {
    let content = '';
    process.stdin.resume();
    process.stdin.on('data', buf => {
      content += buf.toString('utf8');
    });
    process.stdin.on('end', () => resolve(content));
  });
}

export function writeFile(filePath: string, content: string): void {
  return fs.writeFileSync(filePath, content);
}

const paragraphBreak = /\r?\n\r?\n/;

/**
 * Runs a command and returns its stdout.
 * Throws when the command cannot start, is killed by a signal, or exits with a code not in `successExitCodes`.
 * A success exit code other than 0 is still a failure when the command wrote errors and no output.
 * The error of `usageExitCode` keeps the first paragraph of stderr, without the option reference printed after it.
 */
export function execute(
  executable: string,
  args: string[],
  successExitCodes: number[] = [0],
  usageExitCode?: number,
): string {
  const result = childProcess.spawnSync(executable, args, { encoding: 'utf8', maxBuffer: Infinity });
  if (result.error) throw result.error;

  const command = `'${[executable, ...args].join(' ')}'`;
  if (result.status === null) throw new Error(`${command} was killed by signal ${result.signal}`);

  const stderr = result.stderr.trim();
  const errors = result.status === usageExitCode ? stderr.split(paragraphBreak)[0] : stderr;
  const wroteOnlyErrors = result.status !== 0 && result.stdout === '' && errors !== '';
  if (!successExitCodes.includes(result.status) || wroteOnlyErrors) {
    const message = [`${command} exited with code ${result.status}`, errors].filter(Boolean);
    throw new Error(message.join(': '));
  }

  return result.stdout;
}

export function replaceExactly(value: string, searchValue: string, replaceValue: string): string {
  return value.replace(searchValue, () => replaceValue);
}
