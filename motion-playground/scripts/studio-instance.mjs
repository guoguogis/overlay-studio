import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

export const INSTANCE_PATH = '/api/studio-instance';

// 不向页面暴露本机路径。真实目录与发行版本共同决定是否可复用已有服务。
export function studioIdentity(root) {
  let directory = fs.realpathSync(root);
  if (process.platform === 'win32') directory = directory.toLowerCase();
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const version = fs.readFileSync(path.join(root, 'src/version.ts'), 'utf8');
  const id = createHash('sha256').update(JSON.stringify([directory, pkg.version, version])).digest('hex');
  return { app: 'overlay-studio', protocol: 1, id };
}

export function studioInstancePlugin() {
  return {
    name: 'studio-instance',
    configureServer(server) {
      // 在服务启动时固定身份;原目录被新版覆盖后,旧进程不能自称新版。
      const identity = studioIdentity(server.config.root);
      server.middlewares.use(INSTANCE_PATH, (_req, res) => {
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify(identity));
      });
    },
  };
}
