import { ApiClientError, apiUrl, apiWriteHeaders } from '@pm/api-client';

export interface SseEvent {
  event: string;
  data: string;
}

/**
 * POSTs JSON and reads the response as server-sent events (EventSource can
 * only GET). A non-2xx answer before the stream starts throws ApiClientError
 * with the API's JSON error, like the generated client. Yields each
 * `event:` / `data:` block as it arrives; stops when the server ends the
 * stream or `signal` aborts.
 */
export async function* postSse(
  path: string,
  body: unknown,
  signal?: AbortSignal,
): AsyncGenerator<SseEvent> {
  const res = await fetch(apiUrl(path), {
    method: 'POST',
    headers: apiWriteHeaders(),
    body: JSON.stringify(body),
    credentials: 'include',
    signal,
  });
  if (!res.ok) {
    const text = await res.text();
    let parsed: unknown = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      // Not JSON (a proxy's error page): the status is all there is.
    }
    throw new ApiClientError(res.status, parsed);
  }
  if (!res.body) throw new Error('The server sent no stream');

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += value.replace(/\r\n/g, '\n');
    let end: number;
    while ((end = buffer.indexOf('\n\n')) !== -1) {
      const block = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      let event = 'message';
      const data: string[] = [];
      for (const line of block.split('\n')) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''));
      }
      if (data.length > 0) yield { event, data: data.join('\n') };
    }
  }
}
