import { expect, jest, test } from '@jest/globals';

jest.mock('clipboardy', () => {
  throw new Error('Clipboard adapter could not initialize');
});

test('loads the CLI when the clipboard adapter cannot initialize', async () => {
  await expect(import('../cli')).resolves.toHaveProperty('getInput');
});
