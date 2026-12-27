import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { saveProject } from "./project-save.mjs";

/**
 * 工程库:列出 / 新建 / 读取本地工程。
 * 工程仍由 Overlay Studio 自己管理(和「保存工程」写到同一个 exports/projects 目录),
 * 外部站点(例如 Juwei 的工具页)只需要这三件事就能做出「卡片列表 → 点进详情」。
 *
 *   GET  /api/projects          列出 *.overlay.json(按最近修改倒序)
 *   POST /api/projects          新建空白工程 { name?, ratio? } → { id, name }
 *   GET  /api/project-load?id=<file> 读取单个工程 → { id, doc }
 *   POST /api/project-rename    { id, name } 改工程名(文件名不变,只改 JSON 里的 projectName)
 * 注意读取接口不能叫 /api/project —— 那个前缀已被工程包/保存中间件占用(会先返回「只支持 POST」)。
 *
 * 另外提供一套 REST 形态(GET/PUT/PATCH /api/projects/<文件名>),供编辑器统一走
 * 「工程编号 + 乐观锁」的客户端(见 src/overlay/projectFiles.ts)。Juwei 后端入库后
 * 走的是同一组方法,两边路径一致,前端不用按环境分叉。这里的 version 用文件 mtime 充当。
 */
const SUFFIX = ".overlay.json";
const MAX_DOC_BYTES = 32 * 1024 * 1024;

function libraryDir(root) {
  return path.join(root, "exports", "projects");
}

/** 只接受本目录下的 .overlay.json 文件名,挡住 ../ 之类的路径穿越 */
function safeId(raw) {
  const name = path.basename(String(raw || ""));
  if (!name.endsWith(SUFFIX)) return null;
  if (name !== String(raw)) return null;
  return name;
}

function readDoc(file) {
  if (fs.statSync(file).size > MAX_DOC_BYTES) throw new Error("工程文件过大");
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function json(res, code, body) {
  res.statusCode = code;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(body));
}

export function projectLibraryPlugin() {
  return {
    name: "overlay-project-library",
    configureServer(server) {
      const dir = libraryDir(server.config.root);

      server.middlewares.use("/api/projects", (req, res) => {
        // REST 形态:/api/projects/<文件名> —— GET 读、PUT 存、PATCH 改名、DELETE 删
        const rest = String(req.url || "");
        if (rest.startsWith("/") && rest.length > 1) {
          const id = safeId(decodeURIComponent(rest.slice(1).split("?")[0]));
          if (!id) {
            json(res, 400, { ok: false, error: "工程编号无效" });
            return;
          }
          const file = path.join(dir, id);
          // 删除：与 Juwei 侧的 DELETE /overlay/projects/:id 对齐，回退档（iframe）也能删工程
          if (req.method === "DELETE") {
            try {
              fs.rmSync(file, { force: false });
              json(res, 200, { ok: true, id });
            } catch (error) {
              json(res, 404, { ok: false, error: String(error?.message || error) });
            }
            return;
          }
          if (req.method === "GET") {
            try {
              const doc = readDoc(file);
              const stat = fs.statSync(file);
              json(res, 200, {
                ok: true,
                id,
                name: doc.projectName || "未命名动效",
                version: Math.floor(stat.mtimeMs),
                doc,
              });
            } catch (error) {
              json(res, 404, { ok: false, error: String(error?.message || error) });
            }
            return;
          }
          if (req.method === "PUT" || req.method === "PATCH") {
            const chunks = [];
            let size = 0;
            req.on("data", (chunk) => {
              size += chunk.length;
              if (size > MAX_DOC_BYTES) req.destroy();
              else chunks.push(chunk);
            });
            req.on("end", () => {
              try {
                const payload = chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {};
                const previous = readDoc(file);
                let doc = previous;
                if (req.method === "PUT") {
                  doc = payload.doc;
                  if (!doc || !Array.isArray(doc.cards)) throw new Error("工程数据无效");
                  if (!doc.projectName) doc.projectName = previous.projectName;
                } else {
                  const name = Array.from(String(payload.name ?? ""), (c) => (c.charCodeAt(0) < 32 ? "_" : c))
                    .join("")
                    .trim()
                    .slice(0, 60);
                  if (!name) throw new Error("工程名不能为空");
                  doc = { ...previous, projectName: name };
                }
                const tmp = `${file}.${process.pid}-${Date.now()}.part`;
                fs.writeFileSync(tmp, JSON.stringify(doc, null, 2));
                fs.renameSync(tmp, file);
                const stat = fs.statSync(file);
                json(res, 200, {
                  ok: true,
                  id,
                  name: doc.projectName || "未命名动效",
                  version: Math.floor(stat.mtimeMs),
                  updated: stat.mtimeMs,
                });
              } catch (error) {
                json(res, 400, { ok: false, error: String(error?.message || error) });
              }
            });
            return;
          }
          json(res, 405, { ok: false, error: "method not allowed" });
          return;
        }

        if (req.method === "GET") {
          const items = [];
          let names = [];
          try {
            names = fs.readdirSync(dir);
          } catch {
            /* 目录还没建出来 = 空库 */
          }
          for (const name of names) {
            if (!name.endsWith(SUFFIX)) continue;
            const file = path.join(dir, name);
            try {
              const stat = fs.statSync(file);
              const doc = readDoc(file);
              items.push({
                id: name,
                name: doc.projectName || "未命名动效",
                cards: Array.isArray(doc.cards) ? doc.cards.length : 0,
                ratio: doc.ratio || "h",
                updated: stat.mtimeMs,
                // 创建时间给「按创建时间排序」用;某些文件系统读不到 btime 就退回 mtime
                created: stat.birthtimeMs || stat.mtimeMs,
                size: stat.size,
              });
            } catch {
              /* 坏文件跳过,不能让一份损坏的工程把整个列表带挂 */
            }
          }
          items.sort((a, b) => b.updated - a.updated);
          json(res, 200, { ok: true, dir, items });
          return;
        }

        if (req.method === "POST") {
          let body = "";
          req.on("data", (chunk) => {
            body += chunk;
            if (body.length > 1_000_000) req.destroy();
          });
          req.on("end", async () => {
            try {
              const payload = body ? JSON.parse(body) : {};
              const doc = {
                version: 1,
                ratio: ["h", "v", "4:3"].includes(payload.ratio) ? payload.ratio : "h",
                theme: "dark",
                projectId: randomUUID(),
                projectName: String(payload.name || "未命名动效").slice(0, 60),
                cards: [],
              };
              fs.mkdirSync(dir, { recursive: true });
              const file = await saveProject(server.config.root, "json", dir, doc);
              json(res, 200, { ok: true, id: path.basename(file), name: doc.projectName });
            } catch (error) {
              json(res, 400, { ok: false, error: String(error?.message || error) });
            }
          });
          return;
        }

        json(res, 405, { ok: false, error: "method not allowed" });
      });

      server.middlewares.use("/api/project-load", (req, res) => {
        if (req.method !== "GET") {
          json(res, 405, { ok: false, error: "method not allowed" });
          return;
        }
        try {
          const id = safeId(new URL(req.url || "", "http://localhost").searchParams.get("id"));
          if (!id) throw new Error("工程编号无效");
          const doc = readDoc(path.join(dir, id));
          json(res, 200, { ok: true, id, doc });
        } catch (error) {
          json(res, 404, { ok: false, error: String(error?.message || error) });
        }
      });

      /* 编辑中的自动保存要写回**同一份工程文件**。
         以前自动保存落在「工程自动保存/<id>/当前工程.json」,库里那份文件永远是打开时的旧版本,
         关掉再进来就全丢了。这里原地覆盖(临时文件 + rename),文件名(工程编号)不变。 */
      server.middlewares.use("/api/project-file-save", (req, res) => {
        if (req.method !== "POST") {
          json(res, 405, { ok: false, error: "method not allowed" });
          return;
        }
        const chunks = [];
        let size = 0;
        req.on("data", (chunk) => {
          size += chunk.length;
          if (size > MAX_DOC_BYTES) req.destroy();
          else chunks.push(chunk);
        });
        req.on("end", () => {
          try {
            const payload = chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {};
            const id = safeId(payload.id);
            if (!id) throw new Error("工程编号无效");
            const doc = payload.doc;
            if (!doc || !Array.isArray(doc.cards)) throw new Error("工程数据无效");
            const file = path.join(dir, id);
            const previous = readDoc(file);
            // 编辑器没带名字(旧工程/裁剪过的文档)时保留磁盘上的名字,别把工程名冲掉
            if (!doc.projectName) doc.projectName = previous.projectName;
            const tmp = `${file}.${process.pid}-${Date.now()}.part`;
            fs.writeFileSync(tmp, JSON.stringify(doc, null, 2));
            fs.renameSync(tmp, file);
            json(res, 200, { ok: true, id, updated: fs.statSync(file).mtimeMs });
          } catch (error) {
            json(res, 400, { ok: false, error: String(error?.message || error) });
          }
        });
      });

      /* 改名只改工程里的 projectName,文件名保持不动:
         文件名的 timestamp/uuid 是工程的编号(外部站点用它拼 ?project=<文件名>),
         改了文件名就等于换了工程,正在编辑的 iframe 会立刻 404。 */
      server.middlewares.use("/api/project-rename", (req, res) => {
        if (req.method !== "POST") {
          json(res, 405, { ok: false, error: "method not allowed" });
          return;
        }
        let body = "";
        req.on("data", (chunk) => {
          body += chunk;
          if (body.length > 200_000) req.destroy();
        });
        req.on("end", () => {
          try {
            const payload = body ? JSON.parse(body) : {};
            const id = safeId(payload.id);
            if (!id) throw new Error("工程编号无效");
            // 和新建工程同一套清洗规则:控制字符换下划线,首尾空白去掉,空名不落盘
            const name = Array.from(String(payload.name ?? ""), (c) => (c.charCodeAt(0) < 32 ? "_" : c))
              .join("")
              .trim()
              .slice(0, 60);
            if (!name) throw new Error("工程名不能为空");
            const file = path.join(dir, id);
            const doc = readDoc(file);
            doc.projectName = name;
            // 同目录草稿 → rename:别让一次中断把工程写成半份 JSON
            const tmp = `${file}.${process.pid}-${Date.now()}.part`;
            fs.writeFileSync(tmp, JSON.stringify(doc, null, 2));
            fs.renameSync(tmp, file);
            json(res, 200, { ok: true, id, name });
          } catch (error) {
            json(res, 400, { ok: false, error: String(error?.message || error) });
          }
        });
      });
    },
  };
}
