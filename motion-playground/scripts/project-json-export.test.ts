import assert from 'node:assert/strict';
import test from 'node:test';
import { exportProjectJson } from '../src/overlay/projectFiles';

test('JSON export opens the native save picker immediately and writes the document', async () => {
  const originalWindow = globalThis.window;
  let picked = false;
  let contents = '';
  let closed = false;
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {
    showSaveFilePicker: (options: { suggestedName: string }) => {
      picked = true;
      assert.match(options.suggestedName, /^工程-测试-.*\.overlay\.json$/);
      return Promise.resolve({ name: options.suggestedName, createWritable: async () => ({
        write: async (text: string) => { contents = text; },
        close: async () => { closed = true; },
        abort: async () => {},
      }) });
    },
  } });
  try {
    const doc = { projectName: '测试', cards: [{ id: 'one' }] };
    const saving = exportProjectJson(doc, 'unused');
    assert.equal(picked, true, 'the native picker is called before the first await');
    assert.match(await saving ?? '', /\.overlay\.json$/);
    assert.deepEqual(JSON.parse(contents), doc);
    assert.equal(closed, true);
  } finally { Object.defineProperty(globalThis, 'window', { configurable: true, value: originalWindow }); }
});

test('canceling the native save picker leaves the project unchanged', async () => {
  const originalWindow = globalThis.window;
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {
    showSaveFilePicker: async () => { throw new DOMException('Canceled', 'AbortError'); },
  } });
  try { assert.equal(await exportProjectJson({ cards: [] }, 'unused'), null); }
  finally { Object.defineProperty(globalThis, 'window', { configurable: true, value: originalWindow }); }
});

test('JSON export without a native save picker uses the local folder service', async () => {
  const originalWindow = globalThis.window;
  const originalFetch = globalThis.fetch;
  const paths: string[] = [];
  const requests: unknown[] = [];
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {} });
  globalThis.fetch = async (input, options) => {
    const path = String(input);
    paths.push(path);
    requests.push(JSON.parse(String(options?.body)));
    return new Response(JSON.stringify(path === '/api/export-folder'
      ? { ok: true, dir: 'C:\\Output' }
      : { ok: true, file: 'C:\\Output\\工程.overlay.json' }),
    { headers: { 'Content-Type': 'application/json' } });
  };
  try {
    assert.equal(await exportProjectJson({ cards: [] }, 'C:\\Output'), 'C:\\Output\\工程.overlay.json');
    assert.deepEqual(paths, ['/api/export-folder', '/api/project-save/json']);
    assert.deepEqual(requests[0], { initialDir: 'C:\\Output' });
  } finally {
    Object.defineProperty(globalThis, 'window', { configurable: true, value: originalWindow });
    globalThis.fetch = originalFetch;
  }
});
