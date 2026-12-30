import { useCallback, useEffect, useRef, useState } from "react";
import type { OverlayDoc } from "./types";
import { ProjectConflictError, saveLibraryProject, saveProjectFile } from "./projectFiles";

/**
 * Browser recovery remains synchronous; disk writes are serialized and debounced.
 * 从工程库(?project=<编号>)打开的编辑写回**同一份工程**,其余情况沿用原来的自动保存目录。
 *
 * 库工程带乐观锁:每次保存带上次拿到的 version,后端发现对不上就回 409。
 * 这时候**不再继续写**——不然下一次覆盖就把别处的修改悄悄抹了。提示用户刷新,
 * 冲突期间本次会话的自动保存就此停住(界面上会一直挂着这条提示)。
 */
export function useDiskAutosave(
  doc: OverlayDoc | null,
  dir: string,
  ready: boolean,
  libraryId = "",
  baseVersion = 0,
) {
  const current = useRef({ doc, dir, ready, libraryId });
  current.current = { doc, dir, ready, libraryId };
  const queue = useRef(Promise.resolve());
  const lastQueued = useRef("");
  /** 库工程的版本号:打开时从服务端拿,每次保存成功后跟着服务端走 */
  const version = useRef({ id: "", value: 0 });
  if (version.current.id !== libraryId) version.current = { id: libraryId, value: baseVersion };
  else if (baseVersion && baseVersion !== version.current.value) version.current.value = baseVersion;
  /** 冲突后停写 */
  const blocked = useRef("");
  const [status, setStatus] = useState("");
  const flush = useCallback((leaving = false) => {
    const value = current.current;
    if (!value.ready || !value.doc) return;
    if (!value.libraryId && !value.dir) return;
    if (value.libraryId && blocked.current === value.libraryId) return;
    const target = value.libraryId || value.dir;
    const key = JSON.stringify([target, value.doc]);
    if (key === lastQueued.current) return;
    lastQueued.current = key;
    setStatus("工程文件保存中…");
    queue.current = queue.current.then(async () => {
      try {
        if (value.libraryId) {
          const saved = await saveLibraryProject(value.libraryId, value.doc, version.current.value, leaving);
          if (version.current.id === value.libraryId && saved.version) version.current.value = saved.version;
        } else {
          await saveProjectFile("autosave", value.dir, value.doc, leaving && new Blob([key]).size < 60000);
        }
        if (key === lastQueued.current)
          setStatus("上次保存：" + new Date().toLocaleString("zh-CN", { hour12: false }));
      } catch (error) {
        if (error instanceof ProjectConflictError) {
          // 别处已经改过这份工程:停写并说清楚,不要用本地这份把对方的修改覆盖掉
          blocked.current = value.libraryId;
          lastQueued.current = "";
          if (version.current.id === value.libraryId) version.current.value = error.version;
          setStatus("⚠️ 这份工程已在别处被改动，本次修改未保存（刷新页面载入最新版再改）");
          return;
        }
        if (key === lastQueued.current) {
          lastQueued.current = "";
          setStatus("工程文件保存失败：" + String(error));
        }
      }
    });
  }, []);
  useEffect(() => {
    if ((!dir && !libraryId) || !doc) {
      setStatus("");
      return;
    }
    const timer = setTimeout(() => flush(), 800);
    return () => clearTimeout(timer);
  }, [doc, dir, ready, libraryId, flush]);
  useEffect(() => {
    const hide = () => flush(true);
    window.addEventListener("pagehide", hide);
    return () => window.removeEventListener("pagehide", hide);
  }, [flush]);
  return status;
}
