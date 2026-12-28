# Overlay Studio 迁移入 Juwei —— 方案（待确认）

> 结论先行：**同一份源码，两个产物**。
> ① 独立站产物 `dist`：继续由 `overlay-studio.service`（`vite preview`）提供，承担「导出用的 `?export=1` 渲染页」和全部 `/api/export*` 中间件；
> ② 库产物 `overlay-editor.js + overlay-editor.css`：Vite 库模式打出，随 Juwei 前端发布，工具页在 Vue 里 `createRoot` 挂载进 Shadow DOM，**不再用 iframe**。
> 数据（工程）迁入 Juwei 的 SQLite；素材先留在 studio 的 `_media`，随后按存储驱动切到 Juwei 的本地目录 / S3；导出仍由 studio 的 Chromium + ffmpeg 执行，Juwei 侧只建任务、轮询、收产物入库。

---

## 0. 落地状态（2026-12-27，已上线验证）

本轮按「P0 + P1」交付，随后补上「P3 + P4」；P2（素材入库 / S3）仍是待办。

**已完成**
- studio 侧：`src/embed/context.ts`（启动参数 / DOM 根 / 素材根）、`src/embed/index.tsx`（`mountEditor`，Shadow DOM + 内联 CSS）、`vite.lib.config.ts`（库构建 + `:root`→`:host` 改写）、`npm run build:lib`；`App.tsx` / `TopBar.tsx` / `ParamsPanel.tsx` / `mediaUrl.ts` 不再直接依赖 `documentElement`、`document.body`、`BASE_URL`；`clean-build.mjs` 支持 `OVERLAY_LIB=1` 一次产出 `dist` + `dist-embed`（同一份校验过的源码）。
- studio 工程接口：`src/overlay/projectFiles.ts` 改为「工程编号 + 乐观锁」的一组方法（`loadProject` / `saveLibraryProject` / `renameProject`），响应体形状自适应 Juwei 与 studio 两种后端；`project-library.mjs` 补了 REST 形态（`GET/PUT/PATCH /api/projects/<文件名>`），iframe 回退档因此仍然可用。
- Juwei 后端：`overlay_projects` 表（`schema.ts` + `sqlite-schema.ts` DDL）、`routes/overlay.ts`（列表/新建/读取/保存/改名/复制/删除，`:id` 同时接受迁移前的文件名）、`index.ts` 注册 `/overlay`。
- Juwei 前端：`OverlayEditorHost.vue`（动态 `import()` 库产物 → `mountEditor`，返回/改名走回调），`ToolOverlayWorkbench.vue` 支持 `lib | iframe` 两种形态（`NUXT_PUBLIC_OVERLAY_MODE` 一键回退），列表/新建改走 `/api/v1/overlay`。
- 存量迁移：`backend/scripts/import-overlay-projects.mjs`（幂等，编号 = 原文件名，素材路径不动）。
- 部署：`dist-embed` → nginx `^~ /juwei/tools/overlay-embed/`（alias，7 天缓存）；`overlay-studio.service` 与 `/juwei/overlay-api/` 原样保留。
- 线上验证：列表 2 份工程 → 点卡片内联挂载（31 张卡、0 个 iframe、无报错）→ 自动保存把 `version` 从 2 推到 3；接口层跑通 读取/保存/409/改名/新建/删除；`/juwei/overlay-api/export-status` 200、导出 POST 同源判定通过（不再是 403）。

**P3 导出任务化（已完成并线上跑通）**
- Juwei 后端：`overlay_export_jobs` 表 + `services/overlay-export.ts`（串行队列 → 调 studio `POST /api/export` → 轮询 `/api/export-status` 回写 `progress`/`sys_task.params` → 成品与封面拉回 `static/uploads` 并`archiveFileQuietly/syncStaticAssets/renameSyncedAsset` 入资产库），`routes/overlay.ts` 新增 `POST /projects/:id/export`、`GET /exports/:id`、`POST /exports/:id/cancel`；`index.ts` 启动时 `failStaleOverlayExports()` 把重启前的 running/queued 标失败。
- studio：`VideoExport.tsx` 在 `embed && projectId` 时改走服务端导出（提交 job、2 秒轮询 `/api/exports/<id>`、完成即视为已入资产库），`cancel()` 走 `/exports/<id>/cancel`。
- 线上实测：示例工程（17 卡 / 28.5 s）→ prep → sfx → frames(0-92%) → webm(95%) → completed，产出 `webm` + `_poster.webp`，资产库、`sys_task(type=overlay)` 同步 completed；2 核算力下整片约 8~9 分钟。

**P4 存量迁移与核对（已完成）**
- `backend/scripts/import-overlay-projects.mjs` 支持 `--check-media` / `--media-dir`：扫描工程里 `/_media|_projects|demo/...` 引用（连目录一起取）并核对磁盘，缺失即 `exit 1`。
- 线上结果：2 份工程、素材引用 2 个、缺失 0；同一路径 `/juwei/tools/overlay-studio/_media/*.mp4` 带会话访问 200（98 MB）。

**踩到并记下的坑**
1. 库模式没有 `main.tsx`，`index.css` 必须由 `src/embed/index.tsx` 自己引入，否则整套设计令牌（`--bg-app` / `--ink` / `--accent`）缺失，界面透明、文字发黑。
2. `:host[data-form="x"]` 与 `:host:is(...)` 在 Chrome 里都不生效（实测），只有函数式 `:host([data-form="x"])` 能匹配宿主，CSS 改写必须把参数包起来。
3. 库构建若不 define `process.env.NODE_ENV`，React 会带开发版分支打包，宿主页面一加载就 `ReferenceError: process is not defined`。
4. 库产物不能带 `public/`（会把 `_media` 里的用户视频复制进发布目录），`publicDir: false`。
5. 宿主页里拼编辑器地址必须用绝对 URL：`new URL(相对路径, 相对路径)` 直接抛 `Invalid base URL`，动态 `import()` 也会按模块自身位置解析。
6. 自动保存靠 `navigator.locks` 选一个「主人」标签页，两个标签同时打开编辑器时只有一个会写库（已知行为，不是 bug）。
7. Shadow 宿主（`[data-overlay-editor]`）的宽度必须显式给满：宿主容器若是 flex，`:host` 作为 flex item 的 `width:auto` 会按内容宽度收缩（顶部工具栏多长就多宽），窄屏时右侧留出一大条空白。已在 `BASE_CSS` 里给 `:host { width:100%; min-width:0 }`，宿主组件容器改回 `display:block`。
8. 已经部署新前端但没更新 `dist/version.json` 时，页面会被版本巡检自动刷新一次，表现为编辑器一直停在「加载中」——发布时记得同步写 `version.json`。
9. 子路径部署下导出会连撞三处「路径只认根」：`export-frames.mjs` 的素材白名单（`/^(demo|_media|_projects|logos)\//`）要先剥掉部署前缀，否则报「视频素材路径不属于当前工程」；导出页的抽帧地址（清单里的 `/_fxframes/<key>`）要补 `import.meta.env.BASE_URL`，否则图片永远 `complete=false`、报「本帧视频图片未就绪」；`public/_fxframes` 还要在 `dist/` 下做一份 `ln -s ../public/_fxframes dist/_fxframes`（`_media` 已有同样软链）。
10. Ubuntu 22.04 仓库里的 ffmpeg 是 4.4，没有 5.1 才有的 `-fps_mode`：运镜卡（只抽区间）的工程会整条导出失败（`Unrecognized option 'fps_mode'`）。已按版本探测降级，区间帧数对不上时自动退回全量抽取。
11. Juwei 后端用 Node 内置 `fetch` 等 studio 的 `POST /api/export` 会被 undici 默认 5 分钟响应头超时掐断（28 s 的片子要跑 8 分钟），表现为 `fetch failed`。已改用 `node:http` 自己发请求，超时按 40 分钟算。
12. studio 的 `/api/export` 是 busy 单例，第二个并发请求回 429；后端遇到 429 要「等 15 秒重试」而不是判失败，否则用户关掉页面再点一次导出就会看到一条假失败。
13. 导出渲染跑在服务器上的 headless Chrome：Ubuntu 默认只装了 DejaVu / Liberation，**没有中文字体**，卡片与字幕的中文全是方块（浏览器端预览正常，因为本机有字体）。服务器上必须装一次：
    ```sh
    apt-get install -y fonts-noto-cjk
    ```
    并加 `/etc/fonts/conf.d/69-cjk-alias.conf`，把 CSS 字体栈里的 `PingFang SC` / `Hiragino Sans GB` / `Microsoft YaHei` / `IBM Plex Sans SC` / `思源黑体` 等别名指到 `Noto Sans CJK SC`（宋体类指到 `Noto Serif CJK SC`），再 `fc-cache -f`。用 `fc-list :lang=zh` 与 `fc-match "PingFang SC"` 校验。
14. 导出封面的抽帧用的是 ffmpeg 默认 vp9 解码器，它会把 WebM 里的 VP9 alpha 丢掉，抽出来的 `_poster.webp` 是一张不透明的纯黑图（资产库里卡片看着是空的）。抽封面必须 `-c:v libvpx-vp9` 解码 + `-pix_fmt yuva420p`。
15. 后端等渲染的默认超时只有 40 分钟，而 2 核机器上 203 s / 31 张卡的整片要跑约 41 分钟（逐帧 16 分钟 + WebM 编码 25 分钟）：任务被判「渲染超时」失败时，studio 其实还在跑、70 秒后出片成功但没人收。已放宽到 2 小时（可用 `OVERLAY_RENDER_TIMEOUT_MS` 覆盖），超时时顺带调 studio 的 `/api/export-cancel` 释放 busy 单例。

---

## 1. 为什么是「两个产物」而不是「源码并入 Nuxt」

| 约束 | 说明 |
| --- | --- |
| 导出必须是 studio 自己 | `scripts/export-frames.mjs` 用 Puppeteer 打开 `http://localhost:<port>/?export=1` 逐帧截图，`job.base` 由 vite 中间件自己算出（见 `vite.config.ts` 里 `overlayExport()` 的 `job.base`）。把它搬进 Hono/Nuxt 等于重写导出链路。 |
| 构建是「洁净室 + 哈希清单」 | `npm run build` = `scripts/clean-build.mjs`：只允许构建 `scripts/build-inputs.json` 里登记过、且 sha256 对得上的文件。新增任何源文件都要 `npm run build:manifest` 重新登记。把它塞进 Nuxt 的 vite 构建会同时打破两套校验。 |
| 技术栈不同 | studio 是 React 19 + TSX；Juwei 前端是 Nuxt 3 + Vue，`frontend/package.json` 里没有 react。 |

所以「并入 Juwei 打包」采用**库模式**：studio 出 ESM 包 → Juwei 前端当静态资源发布 → 页面动态 `import()` 后挂载。源码只有一份，编辑器体验是「同一个页面内」，但导出与渲染仍留在 studio 服务。

---

## 2. 现状盘点

### 2.1 studio 侧（`d:\code\GitHub\overlay-studio\motion-playground`）

入口与运行参数：
- `src/main.tsx`：`?export=1` → `ExportView`（无头渲染用）；否则 `EulaGate → App`。
- `src/App.tsx`：`?embed=1&project=<工程文件名>` 读出 `embed / embedFile`；自动保存由 `useDiskAutosave(doc, dir, ready, libraryId)` 驱动。
- `src/apiBase.ts`：`API_BASE = import.meta.env.VITE_API_BASE`，`apiUrl()` 把 `/api/x` 换成 `<API_BASE>/x`。**这是接 Juwei 的唯一接缝，已经具备。**

工程与文件接口（全部由 vite 插件提供，只存在于 `vite`/`vite preview` 进程内）：
- `scripts/project-library.mjs`：`GET/POST /api/projects`、`GET /api/project-load`、`POST /api/project-file-save`、`POST /api/project-rename`
- `scripts/project-save.mjs`：`POST /api/project-save/:kind`（`json | pack | autosave`），落 `exports/projects/` 或用户指定目录
- `scripts/project-bundle.mjs`：工程包（`.overlaypack`）读写
- `vite-plugins/overlay-file.js`：工程文件读写
- `vite.config.ts` 的 `overlayExport()`：`/api/media`、`/api/export`、`/api/export-status`、`/api/export-cancel`、`/api/export-file`、`/api/export-open`、`/api/export-folder`、`/api/upload-demo`、`/api/review-log`
- 前端调用方：`src/overlay/projectFiles.ts`（就 3 个 fetch：`saveLibraryProject`、`saveProjectFile('json'|'pack'|'autosave')`）

样式与全局依赖（库模式要处理的硬点）：
- `src/index.css`、`src/App.css`、`src/project-editor.css`、`effects/hud/*.css` 全是**全局 CSS**，`App.css` 里有 251 处 `:root` 选择器（`App.css:1563` 起是 `:root:is([data-form="ios"],…)`）。
- `App.tsx:206-218` 把 `data-form` / `data-palette` 写在 `document.documentElement`。
- `TopBar.tsx:650,698` 用 `document.body` 作为浮层 portal 容器。
- `ExportView.tsx:188` 给 `documentElement` 加 `export-mode`。

### 2.2 Juwei 侧（`d:\code\GitHub\Juwei`）

- 前端：`frontend/app/pages/tools.vue` 注册 `/tools/overlay`；`frontend/app/views/tools/components/ToolOverlayWorkbench.vue` 现在是「卡片列表 + iframe 详情」，`studioBase = <appBase>tools/overlay-studio/`，`apiBase = <appBase>overlay-api`。
- 本地代理：`frontend/app/server/routes/overlay-api/[...path].ts` → `http://localhost:5177/api/*`（生产由 nginx 承担同名映射）。
- 后端范式：`backend/src/routes/editor.ts`（`clip_projects` 的 CRUD + 乐观锁 + 导出建 `sys_task`，用 `canAccess / ownerFilter / ownerStamp` 做多租户）。
- 表：`backend/src/db/schema.ts` 的 `clipProjects`、`assets`、`asset_library`、`media_objects`、`sysTask`。
- 上传落盘：`backend/src/routes/upload.ts` 的 `saveUploadedFile(...)` → `static/uploads`，配 `noteStaticFile / makeStaticReadable`；`POST /upload/overlay-video` 已实现「动效成片入库、保 alpha、带 `_poster.webp`、标题=工程名」。
- S3：`backend/src/services/s3-client.ts` 已有一整套（put/get/presign/list/head/delete/测试连通），`configs/config.example.yaml` 里 `storage.type` 默认 `local`。

---

## 3. 目标架构

```
浏览器（Juwei 页面 /juwei/tools/overlay）
  └─ Vue: ToolOverlayWorkbench.vue          ← 列表页保持现状（工程卡片）
        └─ 详情：<OverlayEditorHost>         ← 新增，非 iframe
              import(`${appBase}embed/overlay-editor.js?v=<buildId>`)
              mountEditor(el, { projectId, mode:'embed', apiBase, exportApiBase,
                                onBack, onRenamed, onExportDone })

接口分三条链路：
  A. 工程数据   → /juwei/api/v1/overlay/projects…      → Hono（SQLite/S3）
  B. 导出渲染   → /juwei/overlay-api/export*           → studio 5178（Chromium+ffmpeg）
  C. 素材二进制 → 阶段一：/juwei/tools/overlay-studio/_media/*
                  阶段二：/juwei/api/v1/upload/media → /juwei/static/uploads/*（或 S3 签名 URL）
```

要点：**A 和 B 必须是两个 base**（`VITE_API_BASE` 只有一个，需要再拆一个 `VITE_EXPORT_API_BASE`，默认等于前者，兼容独立部署）。

---

## 4. 关键技术点

### 4.1 库模式构建（studio 侧）

- 新增 `motion-playground/vite.lib.config.ts`，`build.lib`：
  - `entry: src/embed/index.tsx`（新文件，只导出 `mountEditor` / `unmountEditor`）
  - `formats: ['es']`，`fileName: 'overlay-editor'`，`cssFileName: 'overlay-editor'`
  - **不 external `react` / `react-dom`**：Juwei 是 Vue，没有 React，必须把 React 打进包里（体积约 +45 KB gz，可接受）。
  - `base: './'`（包内不出现绝对路径）；资源（图片/字体/音效）走 `new URL(..., import.meta.url)` 或保留 `BASE` 前缀，不打包进 JS。
- `package.json` 增加 `"build:lib": "npm run build:manifest && vite build --config vite.lib.config.ts --outDir dist-embed"`；`scripts/build-inputs.json` 重新生成，把 `src/embed/*` 与 `vite.lib.config.ts` 登记进去。
- 产物：`dist-embed/overlay-editor.js` + `dist-embed/overlay-editor.css` + 静态资源子目录。

### 4.2 挂载与样式隔离（studio 侧）

新增 `src/embed/index.tsx`：

```tsx
export function mountEditor(el: HTMLElement, opts: EmbedOptions): EmbedHandle
```

- 在 `el` 上挂 **Shadow DOM**（`mode:'open'`）：`const root = el.attachShadow({mode:'open'})`，样式用 `?inline` 导入后注入 `<style>`（`import css from '../index.css?inline'`），避免 Juwei 的 `--bg-base` 等变量污染（Juwei 自己也用 `--bg-*`，直接全局挂会把两边都染花）。
- 新增 vite 插件（仅 lib 配置启用）做 CSS 选择器改写：`:root` → `:host`，`:root:is(…)` → `:host(:is(…))`，`html`/`body` → `:host`。`#root` 选择器不用改（Shadow 内 id 独立）。
- 改 `App.tsx:206-218`：把 `document.documentElement` 换成「当前挂载根」（一个模块级 `getRootElement()`，库模式下返回 shadow host，独立站下返回 `documentElement`），`data-form` / `data-palette` 照旧。
- 改 `TopBar.tsx:650,698`：portal 容器改为 `getPortalContainer()`（Shadow 内一个 `div#portal`）。
- `ExportView.tsx:188` 的 `documentElement.classList.add('export-mode')` 只在 `?export=1` 独立页出现，库模式不会走到，保持不变。
- `EulaGate`：库模式下由宿主决定是否呈现，`mountEditor` 传 `skipEula: true`。

### 4.3 编辑器对外契约（studio 侧）

`mountEditor` 入参（全部有默认值，独立站不传就是现在的行为）：

| 参数 | 作用 |
| --- | --- |
| `projectId` | 打开哪份工程（替代现在的 `?project=`） |
| `mode: 'embed' \| 'standalone'` | `embed` 时顶栏为「返回 + 工程名 + 导出」同行，与现在 `?embed=1` 一致 |
| `apiBase` | 工程数据 base（默认 `VITE_API_BASE` → `/juwei/api/v1/overlay`） |
| `exportApiBase` | 导出 base（默认 `/juwei/overlay-api`） |
| `mediaBase` | 素材相对路径的根（默认 studio 子路径） |
| `onBack()` | 返回列表 |
| `onRenamed({id,name})` | 改名回传（替代 `postMessage`） |
| `onExported(payload)` | 导出完成回传（资产库已入库的 asset id） |

内部把 `location.search` 的读取收敛到 `src/embed/context.ts`：库模式用 props，独立站从 URL 解析。`src/App.tsx` 只读这个 context。

### 4.4 工程数据入库（Juwei 后端）

新表（`backend/src/db/schema.ts`）：

```ts
export const overlayProjects = sqliteTable('overlay_projects', {
  id: text('id').primaryKey(),                 // uuid，前端当作工程编号
  title: text('title').notNull().default('未命名动效'),
  doc: text('doc').notNull().default('{}'),    // 整份 *.overlay.json
  version: integer('version').notNull().default(1),
  ratio: text('ratio').default('h'),
  cardCount: integer('card_count').notNull().default(0),
  durationMs: integer('duration_ms').notNull().default(0),
  coverKey: text('cover_key'),                 // 列表封面（后期接素材库）
  settings: text('settings'),                  // 导出偏好等
  status: text('status').notNull().default('draft'), // draft | exporting | archived
  legacyFile: text('legacy_file'),             // 旧文件名（*.overlay.json），迁移期做 id 映射
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  lastOpenedAt: text('last_opened_at'),
  owner: text('owner'),
})

export const overlayExportJobs = sqliteTable('overlay_export_jobs', { /* 见 4.6 */ })
```

新路由 `backend/src/routes/overlay.ts`，照 `editor.ts` 的写法（`ownerFilter / ownerStamp / canAccess`，`index.ts` 里 `api.route('/overlay', overlay)`）：

| 方法 | 路径 | 语义 |
| --- | --- | --- |
| GET | `/overlay/projects` | 列表：`{items:[{id,title,cardCount,ratio,updatedAt,createdAt,coverUrl}]}`，不返回 doc |
| POST | `/overlay/projects` | 新建，`{title?,ratio?}` → 返回含 doc 的完整项 |
| GET | `/overlay/projects/:id` | 读单份（含 doc） |
| PUT | `/overlay/projects/:id` | 保存，`{doc, baseVersion} `，`baseVersion !== version` → **409 + 最新项**，成功 `version+1`（替代 studio 现在「后写覆盖」） |
| PATCH | `/overlay/projects/:id` | 只改名（不动 doc、不涨 version，对应现在的 `/api/project-rename` 语义） |
| POST | `/overlay/projects/:id/duplicate` | 复制 |
| DELETE | `/overlay/projects/:id` | 删除（素材与成片保留） |
| POST | `/overlay/projects/:id/export` | 建导出任务，见 4.6 |

保留 `legacyFile` 并在 `GET /overlay/projects/:id` 里支持「id 或旧文件名」两种输入，使 `?open=<旧文件名>` 的深链在迁移后仍然可用。

前端改造点（studio 侧，只为库模式启用）：
- `src/overlay/projectFiles.ts`：`saveLibraryProject` 改打 `PUT <apiBase>/projects/:id`（带 `baseVersion`，409 时提示「已在别处被改过」并给「以哪边为准」二选一，不要静默覆盖）；新增 `loadProject / createProject / renameProject / listProjects`（现在这几件事由宿主 Vue 页面直接 fetch，可以先各做各的，等 P1 收尾再统一到 `projectFiles.ts`）。
- `saveProjectFile('json')`（保存到本机文件夹）：Web 端改为**浏览器下载**同名 JSON；`pack`（`.overlaypack`）同样改为下载。这条降级必须明说，因为 `dir` 是桌面路径，服务器上无意义。

### 4.5 素材（P2）

阶段一（不动）：`POST /api/media` 仍落 studio `public/_media`，返回 `<studioBase>/_media/<uuid>-<name>`。库模式下这个 URL 依然可访问（nginx 直接映射到 studio），导出时的 headless Chrome 也能取到。

阶段二：
- 前端把 `POST /api/media` 换成 Juwei `POST /api/v1/upload/media`（复用 `upload.ts::saveUploadedFile` + `media_objects` 记账），返回 `/juwei/static/uploads/...`；
- doc 里的素材路径统一写成**相对部署根**的形式，由 `src/overlay/mediaUrl.ts` 在读取时拼 `mediaBase`（该文件已经做过「剥离部署前缀再匹配」的修复，扩展成「加回 mediaBase」即可）；
- 导出时 `job.assetBase` 传给渲染脚本：`export-frames.mjs` 里现在用 `job.base` 拼素材 URL，改成 `assetBase ?? job.base`，否则 headless Chrome 拿到 `/static/uploads/...` 会去 studio 的 5178 上找 → 404；
- 存储驱动：新增 `backend/src/services/asset-store.ts`，接口 `put(key, body, meta) / url(key) / delete(key)`，`local` 走现有 `static/uploads`，`s3` 走 `services/s3-client.ts`；`configs/config.yaml` 的 `storage.type` 决定。这一步是**为 S3 预留的唯一需要动的层**，业务代码只调 `asset-store`。

### 4.6 导出（P3）

现在：前端 `VideoExport.tsx` 直接 `POST /api/export` → 轮询 `/api/export-status` → 完成后（embed 模式）`assetSync.ts` 把成品 + 封面传给 Juwei `/upload/overlay-video`。

改成「Juwei 建任务 → juwei 侧代理导出 → 任务中心可见」：

1. `POST /overlay/projects/:id/export`（Juwei）：`assertAffordable('export')` → 写 `sys_task(type='overlay', phase='queued')` + `overlay_export_jobs` 行 → 返回 `task_id`。
2. Juwei 后端把 `doc` 原文 `POST` 到 studio `http://127.0.0.1:5178/api/export`（服务间直连，不经过浏览器），拿到 studio 的同步结果（studio 的 `/api/export` 本身就是「等到导出完才回包」，可能几分钟，用长超时 + 心跳写 `touchedAt`）。
3. 完成后 Juwei 拉 `/api/export-file?kind=video&format=webm`、`?kind=poster`，走 `/upload/overlay-video` 既有逻辑入库，回写 `asset_id / poster_key / durationMs`。
4. 失败/取消：`POST /editor/render/:id/abort` 语义复用；studio 侧已有 `/api/export-cancel`（按 `startedAt` 防串台）。
5. 前端 `VideoExport.tsx`：库模式下改为调 Juwei 的导出接口 + 轮询 `GET /overlay/exports/:taskId`，进度仍可从 studio `/api/export-status` 透传（`stage/frame/total`）。

这样「关掉页面导出中断」「看不见任务」的问题一并解决；浏览器不再承担成品上传。

`overlay_export_jobs` 字段：`id, projectId, taskId, format(webm|mov), withSfx, status(queued|running|done|failed|cancelled), stage, progress, outputKey, posterKey, assetId, error, startedAt, finishedAt, owner, createdAt, updatedAt`。

### 4.7 存量迁移（P4）

脚本 `Juwei/backend/scripts/migrate-overlay-projects.mjs`：
- 读 `<overlay-studio>/exports/projects/*.overlay.json` → `overlay_projects`（`id=uuid`，`legacyFile=原文件名`，`title=doc.projectName`，`cardCount=doc.cards.length`，`version=1`）。
- 读 `public/_media/*` → 目标存储（`static/uploads/overlay/…`）→ 写 `media_objects`，并产出一张 `旧路径 → 新 URL` 映射表；`doc` 里字符串替换后再写库（先跑 dry-run 打印将要替换的条数）。
- 幂等：按 `legacyFile` 唯一键 upsert，重复跑不会产生第二份。
- 迁移后 studio 的 `exports/projects` 与 `public/_media` **只读保留一个版本周期**，不删。

---

## 5. 分阶段实施与验收

| 阶段 | 内容 | 验收（线上，保留旧实现可回滚） |
| --- | --- | --- |
| **P0** 库产物打通 | `src/embed/index.tsx`、`vite.lib.config.ts`、CSS `:root→:host`、`data-form`/portal 三处改造；`ToolOverlayWorkbench.vue` 用 `NUXT_PUBLIC_OVERLAY_MODE=lib\|iframe` 开关，lib 时动态 import 并挂载 | 列表页进详情能看到编辑器、卡片库可拖入、预览可播、导出 WebM 成功且进资产库；iframe 模式行为不变 |
| **P1** 工程入库 | `overlay_projects` + `routes/overlay.ts` + 前端切 A 链路；409 冲突处理 | 新建/改名/删除/复制、二次打开内容一致、两标签页同时编辑触发 409 提示、刷新不丢 |
| **P2** 素材入库 | `asset-store.ts`、`upload/media`、`mediaUrl.ts` 拼 `mediaBase`、`export-frames.mjs` 用 `assetBase` | 导入视频/口播/运镜素材后导出无 404、二次打开视频不丢、切 S3 后仍能预览与导出 |
| **P3** 导出任务化 | `overlay_export_jobs` + 后端代理导出 + 任务中心条目 + 自动入库 | 关页面后导出继续、任务中心可见进度与失败原因、产物与封面进资产库 |
| **P4** 存量迁移 | 迁移脚本 + dry-run + 一件件核对 | 旧 `?open=<旧文件名>` 能打开、卡片数/时长与旧列表一致、素材全部可播 |

每阶段固定校验：studio `npm run check:cards` + `npm run build` + `npm run build:lib`；Juwei `backend: tsc --noEmit`、`frontend: npm run generate`；后端迁移 `drizzle-kit generate` 后人工过一遍 SQL。

---

## 6. 构建与部署变更

studio：
- 构建命令新增 `npm run build:lib`，产物 `dist-embed/`。
- 发布路径新增 `/usr/local/juwei/overlay-studio/dist-embed/`，由 nginx 直接暴露为 `^~ /juwei/tools/overlay-embed/`（只读静态，不经过 5178，省一次进程）。
- 现有 `^~ /juwei/tools/overlay-studio/ → 5178` 与 `^~ /juwei/overlay-api/ → 5178/api/` **保持不变**（导出链路仍走它）。
- `vite.lib.config.ts` 要登记进 `scripts/build-inputs.json`，否则 `npm run build` 会报「构建输入与发行清单不符」。

Juwei：
- `nuxt.config.ts` 的 `runtimeConfig.public` 增 `overlayEditorUrl`（默认 `<appBase>tools/overlay-embed/overlay-editor.js`）与 `overlayMode`。
- `frontend/app/pages/tools.vue` / `ToolOverlayWorkbench.vue` 改为 lib 挂载。
- 后端 `.env.example` 增 `OVERLAY_STUDIO_ORIGIN`（服务间直连，默认 `http://127.0.0.1:5178`）。

---

## 7. 回滚

- 前端一处开关：`NUXT_PUBLIC_OVERLAY_MODE=iframe` → 立刻回到今天的 iframe + studio 文件工程（studio 的 `exports/projects` 与接口一行不改，全程保留）。
- 后端新表只增不改，`routes/overlay.ts` 独立挂载，回滚只需不注册路由。
- 素材阶段二上线前，`_media` 保留双写一个周期。
- 部署沿用现值备份：`dist.prev` + `systemctl restart`。

---

## 8. 风险与已识别坑

1. **CSS `:root` 改写**是最大不确定项（251 处）。先在 P0 里只改 lib 构建，独立站产物走原配置，出错不影响今天线上。
2. **localStorage 归并**：库模式跑在 Juwei 域下，studio 的 `FORM_KEY / PALETTE_KEY / AUTOSAVE_KEY / EULA` 直接共享 Juwei 的存储空间，需要加 `overlay.` 前缀，并在首次挂载时做一次旧键迁移。
3. **导出占满 CPU**（2 核机器）：现有 `/api/export` 是 `busy` 单例，Juwei 侧并发导出必须排队，否则第二个请求直接 429。设计里由 `overlay_export_jobs` 做串行队列。
4. **`keepalive` 自动保存**：库模式下页面卸载时不能依赖 `pagehide` 的 30s 超时请求，改为 `navigator.sendBeacon` 打到 Juwei 的保存接口。
5. **子路径**：库包内所有请求都必须基于 `apiBase / exportApiBase / mediaBase` 三个变量拼，禁止再出现 `location.origin + '/api'` 这类写法。
6. **`?export=1` 渲染页**依赖 studio `dist`，所以 studio 的**独立构建不能停**——这条写进运维文档，避免以后有人以为「并入 Juwei 了就把 overlay-studio.service 删掉」。

---

## 9. 待确认（影响 P1/P3 的具体做法）

1. **导出任务是否进 Juwei 任务中心**（`sys_task` + 任务页可见），还是只留在编辑器内的进度条？进任务中心要多一套后端代理与排队。
2. **P2 素材是否本轮就迁**（走 `static/uploads` + `asset-store`），还是先留在 studio 的 `_media`，只做「预留驱动」？
3. **P4 存量工程是否要迁**？（线上现有工程 + `_media` 里的视频）
4. 「保存到本机文件夹 / 导出 `.overlaypack`」在 Web 端降级为**浏览器下载**，是否可接受？
