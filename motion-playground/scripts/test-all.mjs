import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
const tests = fs.readdirSync('scripts').filter(f => /\.test\.(mjs|ts)$/.test(f)).map(f => 'scripts/' + f);
const r = spawnSync(process.execPath, ['node_modules/tsx/dist/cli.mjs', '--tsconfig', 'tsconfig.app.json', '--test', ...tests], { stdio: 'inherit', windowsHide: true });
process.exitCode = r.status ?? 1;
