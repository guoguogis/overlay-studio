export const PROJECT_DIRECTORY_KEY = 'overlayStudioProjectDirectory';

async function folderRequest(body: Record<string, string>, timeoutMs = 10_000) {
  const response = await fetch('/api/export-folder', {
    method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!(response.headers.get('content-type') ?? '').includes('json')) throw new Error('本地文件夹选择服务不可用');
  const data = await response.json();
  if (data.cancelled) return null;
  if (!response.ok || !data.ok) throw new Error(data.error || '保存路径不可用');
  return data;
}

async function validateSaveFolder(dir: string): Promise<string | null> {
  const data = await folderRequest({dir});
  if (data === null) return null;
  if (typeof data.dir !== 'string') throw new Error('本地文件夹服务返回了无效路径');
  return data.dir;
}

async function browseSaveFolder(initialDir: string): Promise<string | null> {
  const data = await folderRequest({initialDir}, 120_000);
  return data === null ? null : typeof data.dir === 'string' ? data.dir : null;
}

/** Share the same first-step save-location panel as JSON export. */
export async function chooseSaveFolder(initialDir: string, title = '选择保存文件夹'): Promise<string | null> {
  if (typeof document === 'undefined') return validateSaveFolder(initialDir);
  return new Promise((resolve) => {
    const backdrop = document.createElement('div');
    backdrop.className = 'project-modal';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-label', title);
    const panel = document.createElement('div');
    const heading = document.createElement('h2');
    heading.textContent = title;
    const label = document.createElement('label');
    label.className = 'project-directory-label';
    label.htmlFor = 'save-folder-path';
    label.textContent = '保存文件夹（也可粘贴完整路径）';
    const input = document.createElement('input');
    input.id = 'save-folder-path';
    input.className = 'ctrl-input json-save-dir';
    input.value = initialDir;
    input.placeholder = '请输入完整文件夹路径';
    const save = document.createElement('button');
    save.textContent = '保存到此位置';
    const browse = document.createElement('button');
    browse.textContent = '浏览其他文件夹…';
    const cancel = document.createElement('button');
    cancel.textContent = '取消';
    const status = document.createElement('p');
    status.className = 'save-folder-status';
    status.setAttribute('role', 'status');
    panel.append(heading, label, input, save, browse, cancel, status);
    backdrop.append(panel);
    document.body.append(backdrop);
    let finished = false;
    const finish = (value: string | null) => {
      if (finished) return;
      finished = true;
      backdrop.remove();
      resolve(value);
    };
    const setBusy = (busy: boolean) => {
      input.disabled = busy;
      save.disabled = busy || !input.value.trim();
      browse.disabled = busy;
      cancel.disabled = busy;
    };
    input.oninput = () => { save.disabled = !input.value.trim(); status.textContent = ''; };
    input.onkeydown = (event) => { if (event.key === 'Enter') { event.preventDefault(); save.click(); } };
    save.onclick = async () => {
      setBusy(true);
      status.textContent = '正在检查保存位置…';
      try { finish(await validateSaveFolder(input.value.trim().replace(/^"(.*)"$/, '$1'))); }
      catch (error) { status.textContent = `保存位置不可用：${String(error)}`; setBusy(false); }
    };
    browse.onclick = async () => {
      setBusy(true);
      status.textContent = '';
      try {
        const chosen = await browseSaveFolder(input.value.trim());
        if (chosen) input.value = chosen;
      } catch (error) { status.textContent = `浏览文件夹失败：${String(error)}`; }
      finally { if (!finished) setBusy(false); }
    };
    cancel.onclick = () => finish(null);
    backdrop.addEventListener('keydown', (event) => {
      event.stopPropagation();
      if (event.key === 'Escape') finish(null);
    });
    setBusy(false);
    input.focus();
    input.setSelectionRange(0, 0);
  });
}

export async function saveProjectFile(kind: 'json' | 'pack' | 'autosave', dir: string, doc: unknown, keepalive = false): Promise<string> {
  const response = await fetch('/api/project-save/' + kind, {
    method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({dir, doc}), keepalive,
  });
  if (!(response.headers.get('content-type') ?? '').includes('json')) throw new Error('本地工程保存服务不可用');
  const data = await response.json();
  if (!response.ok || !data.ok) throw new Error(data.error || '工程保存失败');
  return data.file;
}

/** Keep the browser's file picker inside the click gesture, then write the small JSON directly. */
export async function exportProjectJson(doc: unknown, fallbackDir: string): Promise<string | null> {
  const name = String((doc as {projectName?: string}).projectName || '未命名工程')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/g, '').slice(0, 80) || '未命名工程';
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const suggestedName = `工程-${name}-${stamp}.overlay.json`;
  const pickerWindow = window as Window & {showSaveFilePicker?: (options: {
    id: string; suggestedName: string;
    types: {description: string; accept: Record<string, string[]>}[];
  }) => Promise<FileSystemFileHandle>};
  if (pickerWindow.showSaveFilePicker) {
    let handle: FileSystemFileHandle | null = null;
    try {
      handle = await pickerWindow.showSaveFilePicker({id: 'overlay-studio-json', suggestedName,
        types: [{description: 'Overlay Studio 工程 JSON', accept: {'application/json': ['.json']}}]});
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return null;
      // Embedded browsers may expose the API but block the native picker.
      if (!(error instanceof DOMException) || !['NotAllowedError', 'SecurityError', 'NotSupportedError'].includes(error.name)) throw error;
    }
    if (handle) {
      const writable = await handle.createWritable();
      try { await writable.write(JSON.stringify(doc, null, 2)); await writable.close(); }
      catch (error) { await writable.abort().catch(() => {}); throw error; }
      return handle.name;
    }
  }
  const dir = await browseSaveFolder(fallbackDir);
  return dir ? saveProjectFile('json', dir, doc) : null;
}
