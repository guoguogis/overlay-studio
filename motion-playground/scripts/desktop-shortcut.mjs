#!/usr/bin/env node
/**
 * 在桌面放一个「打开 Overlay Studio」入口,指向项目自带的双击启动器。
 *
 *   npm run desktop
 *
 * 启动器本身必须留在 motion-playground 里(它靠自己所在目录找项目),
 * 所以桌面放的是 Mac 的访达替身 / Windows 的 .lnk 快捷方式,不是文件本体。
 * 重复运行会覆盖旧的,不会堆出第二个。
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const MP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const NAME = "打开 Overlay Studio";

function fail(msg) {
  console.error(`❌ ${msg}`);
  process.exit(1);
}

if (process.platform === "darwin") {
  const launcher = path.join(MP, "启动 Overlay Studio.command");
  if (!fs.existsSync(launcher)) fail(`找不到启动器:${launcher}`);
  // 从 ZIP 解出来的文件可能丢了可执行位、带着系统的下载隔离标记,双击会被拦。只动这一个文件。
  try { fs.chmodSync(launcher, 0o755); } catch {}
  spawnSync("xattr", ["-d", "com.apple.quarantine", launcher], { stdio: "ignore" });

  const script = `
    tell application "Finder"
      set src to POSIX file ${JSON.stringify(launcher)} as alias
      set dst to path to desktop
      if exists item "${NAME}" of dst then delete item "${NAME}" of dst
      set a to make new alias file at dst to src
      set name of a to "${NAME}"
      return (POSIX path of (dst as alias)) & "${NAME}"
    end tell`;
  const r = spawnSync("osascript", ["-e", script], { encoding: "utf8" });
  if (r.status !== 0) {
    fail(`访达没能创建替身。${r.stderr.trim()}\n` +
      `   如果弹出「是否允许控制访达」请点允许,然后重跑 npm run desktop。\n` +
      `   手动做法:右键「启动 Overlay Studio.command」→ 制作替身 → 拖到桌面。`);
  }
  console.log(`✅ 桌面上有了「${NAME}」,双击它就能打开 Overlay Studio。\n   ${r.stdout.trim()}`);
} else if (process.platform === "win32") {
  const launcher = path.join(MP, "start-overlay-studio.bat");
  if (!fs.existsSync(launcher)) fail(`找不到启动器:${launcher}`);
  // PowerShell 命令写进临时 .ps1 再跑,避免中文名在命令行参数里被编码搞坏。
  const ps1 = path.join(os.tmpdir(), "overlay-studio-desktop-shortcut.ps1");
  fs.writeFileSync(ps1, "﻿" + `
    $d = [Environment]::GetFolderPath('Desktop')
    $p = Join-Path $d '${NAME}.lnk'
    $s = (New-Object -ComObject WScript.Shell).CreateShortcut($p)
    $s.TargetPath = '${launcher.replace(/'/g, "''")}'
    $s.WorkingDirectory = '${MP.replace(/'/g, "''")}'
    $s.Save()
    Write-Output $p
  `, "utf8");
  const r = spawnSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", ps1], { encoding: "utf8" });
  try { fs.unlinkSync(ps1); } catch {}
  if (r.status !== 0) {
    fail(`没能创建快捷方式。${(r.stderr || r.stdout).trim()}\n` +
      `   手动做法:右键 start-overlay-studio.bat → 发送到 → 桌面快捷方式。`);
  }
  console.log(`✅ 桌面上有了「${NAME}」,双击它就能打开 Overlay Studio。\n   ${r.stdout.trim()}`);
} else {
  fail("这个命令只支持 macOS 和 Windows。Linux 请直接在 motion-playground 里运行 npm run dev。");
}
