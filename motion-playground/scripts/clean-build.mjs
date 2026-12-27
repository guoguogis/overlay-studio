import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fs.realpathSync(fileURLToPath(new URL('..', import.meta.url)));
const inputs = JSON.parse(fs.readFileSync(path.join(root, 'scripts/build-inputs.json'), 'utf8'));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

function copyInput(name, expected, destination) {
  if (name.includes('\\') || name.includes(':') || name.split('/').some(part => !part || part === '.' || part === '..')) {
    throw Error(`构建清单中的路径无效：${name}`);
  }
  const source = path.join(root, name);
  if (fs.realpathSync(source) !== source || !fs.statSync(source).isFile()) throw Error(`构建输入必须是普通文件：${name}`);
  let bytes = fs.readFileSync(source);
  if (sha(bytes) !== expected && /\.(?:[cm]?[jt]sx?|mts|json|css|html|svg|srt|txt|md)$/.test(name)) {
    // Git for Windows can check out text with CRLF. Build from the recorded canonical bytes.
    bytes = Buffer.from(bytes.toString('utf8').replaceAll('\r\n', '\n'));
  }
  if (sha(bytes) !== expected) throw Error(`构建输入与发行清单不符：${name}。请使用干净源码；维护者可核对暂存改动后更新构建清单。`);
  const target = path.join(destination, name);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, bytes);
}

/** 整树删除:Windows 上刚写完的文件常被杀毒/索引器/回收站截走,给足重试的余地 */
function rmTree(target) {
  fs.rmSync(target, { recursive: true, force: true, maxRetries: 20, retryDelay: 300 });
}

function installDist(built, target = 'dist') {
  const dist = path.join(root, target);
  // 整目录 rename 在这台机器上会被系统占用拦下(实测 EPERM),
  // 所以不走「暂存目录 + rename」发布,改成先清旧 dist、再逐文件复制过去:
  // 可覆盖、可重试,不会因为一次目录移动失败就把已经构建好的产物丢掉。
  if (fs.existsSync(dist)) {
    if (!fs.lstatSync(dist).isDirectory()) throw Error(`${target} 不是普通目录`);
    try { rmTree(dist); } catch (error) { console.warn(`旧 ${target} 没删干净,继续覆盖:${error.message}`); }
  }
  fs.cpSync(built, dist, { recursive: true, force: true });
}

const clean = fs.mkdtempSync(path.join(os.tmpdir(), 'overlay-free-build-'));
try {
  for (const [name, hash] of Object.entries(inputs)) copyInput(name, hash, clean);
  const run = args => execFileSync(process.execPath, args, { cwd: clean, stdio: 'inherit' });
  if (!process.env.npm_execpath) throw Error('请运行 npm run build');
  run([process.env.npm_execpath, 'ci', '--include=dev', '--ignore-scripts', '--prefer-offline', '--no-audit', '--no-fund']);
  run(['node_modules/typescript/bin/tsc', '-b']);
  run(['node_modules/vite/bin/vite.js', 'build']);
  installDist(path.join(clean, 'dist'));
  // 库产物（嵌到 Juwei 页面里那份）默认不构建：它依赖 OVERLAY_MEDIA_BASE 决定素材根，
  // 只有发布 Juwei 时才需要，用 OVERLAY_LIB=1 显式打开，产物同样出自这份校验过的源码。
  if (process.env.OVERLAY_LIB === '1') {
    run(['node_modules/vite/bin/vite.js', 'build', '--config', 'vite.lib.config.ts']);
    installDist(path.join(clean, 'dist-embed'), 'dist-embed');
  }
  console.log(`已用 ${Object.keys(inputs).length} 个校验过的源码文件构建 ${process.env.OVERLAY_LIB === '1' ? 'dist 与 dist-embed' : 'dist'}`);
} finally { fs.rmSync(clean, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
