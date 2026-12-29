import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { inspectInstance, launchStudio } from './start-studio.mjs';
import { INSTANCE_PATH, studioIdentity, studioInstancePlugin } from './studio-instance.mjs';

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), '编辑台 中文目录-'));
  fs.mkdirSync(path.join(root, 'src'));
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ type: 'module', version: '1.1.0' }));
  fs.writeFileSync(path.join(root, 'src/version.ts'), 'export const VERSION_LABEL = "v1.1.0";');
  return { root, cleanup: () => fs.rmSync(root, { recursive: true, force: true }) };
}
async function listen(handler) {
  const server = http.createServer(handler);
  server.listen(0, 'localhost'); await once(server, 'listening');
  const port = server.address().port;
  return { server, port, base: `http://localhost:${port}/`, close: () => new Promise(resolve => { server.closeAllConnections(); server.close(resolve); }) };
}

test('same installation is reusable; other directories, old versions and unknown servers remain untouched', async () => {
  const a = fixture(), b = fixture();
  let payload = studioIdentity(a.root), requests = 0, opened = 0;
  const live = await listen((req, res) => { requests++; assert.equal(req.headers.connection, 'close'); assert.equal(req.url, INSTANCE_PATH); res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(payload)); });
  try {
    assert.equal(await inspectInstance(a.root, live.base), 'same');
    const result = await launchStudio({ root: a.root, port: live.port, open: async url => { assert.equal(url, live.base); opened++; } });
    assert.equal(result.reused, true); assert.equal(result.server, null); assert.equal(opened, 1);
    await assert.rejects(launchStudio({ root: b.root, port: live.port, open: async () => opened++ }), /先保存工作并手动关闭/);
    fs.writeFileSync(path.join(a.root, 'src/version.ts'), 'export const VERSION_LABEL = "v1.2.0";');
    await assert.rejects(launchStudio({ root: a.root, port: live.port, open: async () => opened++ }), /占用/);
    payload = { app: 'another-app' };
    await assert.rejects(launchStudio({ root: a.root, port: live.port, open: async () => opened++ }), /占用/);
    assert.equal(opened, 1); assert(requests >= 5); assert(live.server.listening);
  } finally { await live.close(); a.cleanup(); b.cleanup(); }
});

test('legacy HTML, failing HTTP and nonresponsive services are conflicts, not free ports', async () => {
  const f = fixture(); let mode = 'html';
  const live = await listen((_req, res) => { if(mode === 'hang') return; res.statusCode = mode === 'error' ? 500 : 200; res.end('<html>old studio</html>'); });
  try {
    assert.equal(await inspectInstance(f.root, live.base), 'conflict');
    mode = 'error'; assert.equal(await inspectInstance(f.root, live.base), 'conflict');
    mode = 'hang'; assert.equal(await inspectInstance(f.root, live.base, 40), 'conflict');
    await live.close(); assert.equal(await inspectInstance(f.root, live.base), 'free');
  } finally { if (live.server.listening) await live.close(); f.cleanup(); }
});

test('identity is captured at startup and does not expose installation paths', () => {
  const f = fixture(); let handler;
  try {
    const original = studioIdentity(f.root);
    studioInstancePlugin().configureServer({ config: { root: f.root }, middlewares: { use: (_route, fn) => handler = fn } });
    fs.writeFileSync(path.join(f.root, 'src/version.ts'), 'new release');
    let result; const headers = {};
    handler({}, { setHeader: (key, value) => headers[key] = value, end: raw => result = JSON.parse(raw) });
    assert.deepEqual(result, original); assert.notDeepEqual(result, studioIdentity(f.root));
    assert.equal(JSON.stringify(result).includes(f.root), false); assert.equal(headers['Cache-Control'], 'no-store');
  } finally { f.cleanup(); }
});

test('free port starts the requested Vite instance before opening; a second launch reuses it', async () => {
  const f = fixture(); let server;
  const spare = await listen((_req, res) => res.end('reserve')); const port = spare.port; await spare.close();
  try {
    const plugin = fileURLToPath(new URL('./studio-instance.mjs', import.meta.url));
    fs.writeFileSync(path.join(f.root, 'vite.config.mjs'), `import {studioInstancePlugin} from ${JSON.stringify(plugin)}; export default {plugins:[studioInstancePlugin()]};`);
    fs.writeFileSync(path.join(f.root, 'index.html'), '<html><body>Launcher test</body></html>');
    let opened = 0;
    const open = async base => { assert.equal(await inspectInstance(f.root, base), 'same'); opened++; };
    const first = await launchStudio({ root: f.root, port, open }); server = first.server;
    assert.equal(first.reused, false); assert(server.httpServer.listening);
    const second = await launchStudio({ root: f.root, port, open });
    assert.equal(second.reused, true); assert.equal(opened, 2);
  } finally { await server?.close(); f.cleanup(); }
});
