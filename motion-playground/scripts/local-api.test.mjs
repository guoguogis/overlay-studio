import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

// Vite 把 port: 0 当成默认 5173,本机 5173 被占时测试会失败;先向系统要一个真空闲端口
function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer().once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

async function fixture(run) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'overlay-api-'));
  fs.writeFileSync(path.join(root, 'package.json'), '{"name":"overlay-api-test","version":"0.0.0","type":"module"}');
  fs.mkdirSync(path.join(root, 'src'));
  fs.writeFileSync(path.join(root, 'src/version.ts'), 'export const VERSION = "test";');
  let server;
  try {
    server = await createServer({
      configFile: fileURLToPath(new URL('../vite.config.ts', import.meta.url)),
      root, logLevel: 'silent',
      server: { host: '127.0.0.1', port: await freePort(), open: false, hmr: false },
    });
    await server.listen();
    const base = `http://127.0.0.1:${server.httpServer.address().port}`;
    await run({ root, base });
  } finally {
    await server?.close();
    fs.rmSync(root, { recursive: true, force: true });
  }
}

test('local APIs reject foreign browser requests before reading or changing project files', async () => {
  await fixture(async ({ root, base }) => {
    const routes = ['/api/review-log', '/api/media', '/api/upload-demo?name=demo.mp4', '/api/project-save/json', '/api/export'];
    routes.push('/api/overlay', '/api/overlay-archive');
    for (const route of routes) {
      const res = await fetch(base + route, { method: 'POST', headers: { Origin: 'https://unrelated.example', 'Content-Type': 'text/plain' }, body: '{}' });
      assert.equal(res.status, 403, route);
    }
    for (const headers of [{ Origin: 'null' }, { Origin: base.replace('http:', 'https:') }, { 'Sec-Fetch-Site': 'cross-site' }]) {
      assert.equal((await fetch(base + '/api/export-status', { headers })).status, 403);
    }
    assert.equal(fs.existsSync(path.join(root, 'exports')), false);
    assert.equal(fs.existsSync(path.join(root, 'public')), false);
    for (const headers of [{ Origin: base }, {}]) {
      const res = await fetch(base + '/api/review-log', { method: 'POST', headers, body: '{}' });
      assert.equal(res.status, 200, 'editor and local CLI remain supported');
    }
    assert.equal(fs.readdirSync(path.join(root, 'exports/review-logs')).length, 2);
  });
});

test('demo uploads accept literal percent characters and decode filenames only once', async () => {
  await fixture(async ({ root, base }) => {
    for (const name of ['完成100%.mp4', 'literal%2Fname.mp4']) {
      const res = await fetch(base + '/api/upload-demo?name=' + encodeURIComponent(name), {
        method: 'POST', headers: { Origin: base }, body: 'video fixture',
      });
      assert.equal(res.status, 200, name);
      const data = await res.json();
      const file = decodeURIComponent(new URL(data.src, base).pathname).split('/').pop();
      assert.ok(file.endsWith(name.replace(/[^\w.一-龥()-]/g, '_')), file);
      assert.equal(fs.readFileSync(path.join(root, 'public/demo', file), 'utf8'), 'video fixture');
    }
  });
});
