import { createServer, IncomingMessage, Server } from 'http';
import { AddressInfo } from 'net';

import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';

import { put } from '../http-utils';

type Received = { method?: string; headers: IncomingMessage['headers']; body: string };

let server: Server;
let baseUrl: string;
const received: Received[] = [];

beforeAll(async () => {
  server = createServer((request, response) => {
    let body = '';
    request.on('data', chunk => (body += chunk));
    request.on('end', () => {
      received.push({ method: request.method, headers: request.headers, body });
      if (request.url === '/not-json') {
        response.writeHead(502, { 'Content-Type': 'text/html' });
        response.end('<html>Bad gateway</html>');
      } else {
        response.writeHead(200, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify({ id: 'abc123', echo: JSON.parse(body) }));
      }
    });
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise(resolve => server.close(resolve));
});

describe('put', () => {
  test('should send the payload as JSON and parse the JSON response', async () => {
    const response = await put(`${baseUrl}/api/diff/`, { diff: 'a diff' });

    expect(response).toStrictEqual({ id: 'abc123', echo: { diff: 'a diff' } });
    const request = received[received.length - 1];
    expect(request.method).toBe('PUT');
    expect(request.headers['content-type']).toBe('application/json');
    expect(request.headers.accept).toBe('application/json');
    expect(request.body).toBe('{"diff":"a diff"}');
  });

  test('should report a response that is not JSON with its body', async () => {
    const error = await put(`${baseUrl}/not-json`, { diff: 'x' }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toBe('Failed to parse response json.\nBody:\n\n<html>Bad gateway</html>');
    expect((error as Error).cause).toBeInstanceOf(SyntaxError);
  });

  test('should reject when the server cannot be reached', async () => {
    const closed = createServer();
    await new Promise<void>(resolve => closed.listen(0, '127.0.0.1', resolve));
    const { port } = closed.address() as AddressInfo;
    await new Promise(resolve => closed.close(resolve));

    await expect(put(`http://127.0.0.1:${port}/`, {})).rejects.toThrow('fetch failed');
  });
});
