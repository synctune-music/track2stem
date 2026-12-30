import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { deleteJson, getJson, postJson, uploadForm } from './http.js';

class FakeUpload {
  constructor() {
    this.upload = {};
    FakeUpload.last = this;
  }
  open(...args) { this.opened = args; }
  send(body) { this.body = body; }
  finish(status, responseText) {
    Object.assign(this, { status, responseText });
    this.onload();
  }
}

describe('HTTP requests', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
    vi.stubGlobal('XMLHttpRequest', FakeUpload);
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  test('sends and reads JSON', async () => {
    fetch.mockImplementation(async () => new Response('{"id":"synthetic"}'));
    await expect(getJson('/api/jobs/synthetic')).resolves.toEqual({ id: 'synthetic' });
    await expect(postJson('/api/import', { url: 'synthetic' })).resolves.toEqual({ id: 'synthetic' });
    expect(fetch).toHaveBeenLastCalledWith('/api/import', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"url":"synthetic"}',
    });
    await deleteJson('/api/jobs/synthetic');
    expect(fetch).toHaveBeenLastCalledWith('/api/jobs/synthetic', { method: 'DELETE' });
  });

  test.each([
    ['{"error":"Synthetic error"}', { error: 'Synthetic error' }],
    ['<html>Too large</html>', '<html>Too large</html>'],
  ])('keeps the status and body of a failed request and upload', async (body, data) => {
    fetch.mockResolvedValue(new Response(body, { status: 413 }));
    await expect(getJson('/api/jobs')).rejects.toMatchObject({ response: { status: 413, data } });
    const upload = uploadForm('/api/upload', new FormData(), vi.fn());
    FakeUpload.last.finish(413, body);
    await expect(upload).rejects.toMatchObject({ response: { status: 413, data } });
  });

  test('reports progress and resolves an upload', async () => {
    const form = new FormData();
    const onProgress = vi.fn();
    const upload = uploadForm('/api/upload', form, onProgress);
    const sent = FakeUpload.last;
    expect(sent.opened).toEqual(['POST', '/api/upload']);
    expect(sent.body).toBe(form);
    sent.upload.onprogress({ loaded: 25, total: 100 });
    expect(onProgress).toHaveBeenCalledWith({ loaded: 25, total: 100 });
    sent.finish(201, '{"id":"synthetic"}');
    await expect(upload).resolves.toEqual({ id: 'synthetic' });
  });

  test('explains an unreachable server', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(getJson('/api/jobs')).rejects.toThrow('Could not reach the server');
    const upload = uploadForm('/api/upload', new FormData(), vi.fn());
    FakeUpload.last.onerror();
    await expect(upload).rejects.toThrow('Could not reach the server');
  });
});
