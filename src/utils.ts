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
 * Keeps the errors and the usage synopsis of a failed command, without the option reference printed after them.
 */
function withoutOptionReference(stderr: string): string {
  const usageStart = stderr.search(/^usage:/m);
  if (usageStart === -1) return stderr.trim();

  const [usage] = stderr.slice(usageStart).split(paragraphBreak);
  return stderr.slice(0, usageStart + usage.length).trim();
}

/**
 * Runs a command and returns its stdout.
 * Throws when the command cannot start, is killed by a signal, or exits with a code not in `successExitCodes`.
 * A success exit code other than 0 is still a failure when the command wrote errors and no output.
 */
export function execute(executable: string, args: string[], successExitCodes: number[] = [0]): string {
  const result = childProcess.spawnSync(executable, args, { encoding: 'utf8', maxBuffer: Infinity });
  if (result.error) throw result.error;

  const command = `'${[executable, ...args].join(' ')}'`;
  if (result.status === null) throw new Error(`${command} was killed by signal ${result.signal}`);

  const stderr = withoutOptionReference(result.stderr);
  const wroteOnlyErrors = result.status !== 0 && result.stdout === '' && stderr !== '';
  if (!successExitCodes.includes(result.status) || wroteOnlyErrors) {
    const message = [`${command} exited with code ${result.status}`, stderr].filter(Boolean);
    throw new Error(message.join(': '));
  }

  return result.stdout;
}

export function replaceExactly(value: string, searchValue: string, replaceValue: string): string {
  return value.replace(searchValue, () => replaceValue);
}
