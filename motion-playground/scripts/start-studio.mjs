#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import { INSTANCE_PATH, studioIdentity } from './studio-instance.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function connectionRefused(error) {
  const cause = error.cause ?? error;
  return cause.code === 'ECONNREFUSED' ||
    (Array.isArray(cause.errors) && cause.errors.length > 0 && cause.errors.every(connectionRefused));
}

export async function inspectInstance(root, base, timeout = 1500) {
  const wanted = studioIdentity(root);
  try {
    // 启动探测不复用 HTTP 连接:原服务刚退出时,连接池里的旧 socket 可能仍存在。
    const response = await fetch(new URL(INSTANCE_PATH, base), { signal: AbortSignal.timeout(timeout), redirect: 'error', headers: { Connection: 'close' } });
    if (!response.ok) return 'conflict';
    const actual = await response.json();
    return actual?.app === wanted.app && actual.protocol === wanted.protocol && actual.id === wanted.id ? 'same' : 'conflict';
  } catch (error) {
    // 只有明确拒绝连接才算空闲。超时、旧版 HTML、错误响应都不能打开或抢占。
    return connectionRefused(error) ? 'free' : 'conflict';
  }
}

function runOpener(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: 'ignore', windowsHide: true });
    child.once('error', reject);
    child.once('exit', (code) => code === 0 ? resolve() : reject(new Error(`${command} exit ${code}`)));
  });
}

export async function openStudio(base) {
  if (process.platform === 'darwin') {
    try { await runOpener('open', ['-a', 'Google Chrome', base]); }
    catch { await runOpener('open', [base]); }
  } else if (process.platform === 'win32') {
    // URL 由本启动器生成,不含用户文本;不把安装目录塞进 shell 命令。
    await runOpener('cmd.exe', ['/d', '/c', 'start', '', base]);
  } else {
    await runOpener('xdg-open', [base]);
  }
}

export async function launchStudio({ root = ROOT, port = 5177, open = openStudio } = {}) {
  const base = `http://localhost:${port}/`;
  const state = await inspectInstance(root, base);
  if (state === 'conflict') throw new Error(`端口 ${port} 已被旧版、其他目录的编辑台或其他程序占用。请先保存工作并手动关闭原来的服务窗口，再启动本目录的 Overlay Studio。`);
  if (state === 'same') {
    await open(base);
    return { reused: true, server: null };
  }
  const { createServer } = await import('vite');
  const server = await createServer({ root, server: { port, strictPort: true, open: false } });
  try {
    // 直到本目录的服务确实就绪才打开。探测后端口被抢占时 strictPort 会拒绝启动。
    await server.listen();
  } catch (error) {
    await server.close();
    throw error;
  }
  server.printUrls();
  try { await open(base); }
  catch { console.warn(`浏览器未能自动打开,请手动访问 ${base}`); }
  return { reused: false, server };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  launchStudio().catch(error => {
    console.error(`❌ ${error.message}`);
    process.exitCode = 1;
  });
}
