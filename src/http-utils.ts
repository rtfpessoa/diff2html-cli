import fetch from 'node-fetch';

export function put(url: string, payload: object): Promise<unknown> {
  return fetch(url, {
    method: 'PUT',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  }).then(async response => {
    const bodyText = await response.text();
    try {
      return JSON.parse(bodyText);
    } catch (error) {
      if (error instanceof SyntaxError) {
        // eslint-disable-next-line preserve-caught-error -- Node 12 does not support Error cause options.
        throw new Error(`Failed to parse response json.\nBody:\n\n${bodyText}`);
      } else {
        throw error;
      }
    }
  });
}
