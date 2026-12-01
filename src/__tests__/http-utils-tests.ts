import { createServer } from 'http';
import { AddressInfo } from 'net';
import { afterAll, beforeAll, describe, expect, jest, test } from '@jest/globals';

import { put } from '../http-utils';

const requestSpy = jest.fn();
const server = createServer((request, response) => {
  let body = '';
  request.setEncoding('utf8');
  request.on('data', chunk => {
    body += chunk;
  });
  request.on('end', () => {
    requestSpy(request.method, request.url, request.headers.accept, request.headers['content-type'], body);
    response.end(request.url === '/diff' ? '{"id":"local"}' : 'not JSON');
  });
});

let origin: string;

beforeAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close(error => (error ? reject(error) : resolve()));
  });
});

describe('put', () => {
  test('should send the JSON payload as a PUT and read the response', async () => {
    await expect(put(`${origin}/diff`, { diff: 'input' })).resolves.toEqual({ id: 'local' });

    expect(requestSpy).toHaveBeenCalledWith('PUT', '/diff', 'application/json', 'application/json', '{"diff":"input"}');
  });

  test('should report invalid JSON with the response body', async () => {
    await expect(put(`${origin}/invalid`, { diff: 'input' })).rejects.toThrow(
      'Failed to parse response json.\nBody:\n\nnot JSON',
    );
  });
});
