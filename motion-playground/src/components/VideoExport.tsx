import { useEffect, useRef, useState } from "react";
import { apiUrl, dataApiUrl } from "../apiBase";
import { syncExportedAsset } from "../assetSync";
import { ExportOptions } from "./ExportOptions";
import { exportProgressView, type ExportProgressState } from "../exportProgress";
import { exportFailureMessage } from "../exportFailure";
import type { OverlayDoc, OverlayCard } from "../overlay/types";
import "./video-export.css";

type Job = {
  requestId: string;
  mode: "timeline";
  doc: OverlayDoc;
  duration: number;
  timelineStart?: number;
  fps: number;
  scale: number;
  speed: number;
  outputDir: string;
  outputs: string[];
  fastPng: boolean;
  compatibilityMode: boolean;
  parallelFrames: boolean;
  exportMode: "stream" | "sequence";
  /** 封面帧时刻（相对成片起点）：取画面最满的一刻，避免抽到动效空档 */
  posterAt?: number;
  /** 是否额外落一份独立音效轨（.m4a + 清单）；默认 false，音效已混进成片 */
  sfxTrack?: boolean;
  /** 是否把参考视频垫在动效下面一起导出成 MP4（H.264 + 原声）；默认 false，只出透明动效层 */
  withRefVideo?: boolean;
};
type Result = {
  ok: boolean;
  cancelled?: boolean;
  error?: string;
  details?: string;
  mov?: string;
  webm?: string;
  /** 带参考视频的 MP4 成片（勾了「将参考视频一起导出」时才有） */
  mp4?: string;
  dir?: string;
  sfxAudio?: string;
  poster?: string;
};
interface Props {
  open: boolean;
  close: () => void;
  selection: OverlayCard | null;
  onSaveProject: () => void;
  onExportJson: () => void;
  library: boolean;
  title: string;
  projectDir: string;
  document: OverlayDoc | null;
  effectId: string;
  params: Record<string, unknown>;
  scale: number;
  speed: number;
  videoScale: number;
  onBusy: (busy: boolean) => void;
  onTimelineExport: () => void;
  onFps: (rate: number) => void;
  onConfigure: () => void;
  /** 从 Juwei 工具页打开：导出完成后自动同步资产库 */
  embed: boolean;
  /** 当前工程编号（库模式必有）：服务端导出按它把成品挂到工程上 */
  projectId?: string;
}
/**
 * 封面帧时刻：在所有卡片的中点里挑「同时在场卡片最多」的那一个。
 * 透明动效层抽到空档就是一张空白封面，所以不能固定抽 0.5s。
 */
function posterTimeOf(doc: OverlayDoc | null, duration: number, offset: number): number {
  const cards = (doc?.cards ?? []).filter(
    (card) => card.kind !== "caption-track" && Number.isFinite(card.start) && Number.isFinite(card.end) && card.end > card.start,
  );
  let at = duration / 2;
  if (cards.length) {
    let best = cards[0];
    let bestScore = -1;
    for (const card of cards) {
      const mid = (card.start + card.end) / 2;
      const score = cards.filter((other) => mid >= other.start && mid <= other.end).length;
      if (score > bestScore) {
        bestScore = score;
        best = card;
      }
    }
    at = (best.start + best.end) / 2 - offset;
  }
  return Math.min(Math.max(at, 0.05), Math.max(0.05, duration - 0.1));
}
/** 资产库标题：工程名 + 导出时刻，避免同一个工程多次导出撞成一个名字 */
function assetTitleOf(name?: string) {
  const pad = (n: number) => String(n).padStart(2, "0");
  const now = new Date();
  const base = String(name || "动效编排").trim().slice(0, 40);
  return `${base} · ${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
}
function stored(key: string) {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}
function remember(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Session values still apply. */
  }
}
async function request<T>(route: string, body?: unknown): Promise<T> {
  const r = await fetch(
    apiUrl("/api/" + route),
    body === undefined
      ? { cache: "no-store" }
      : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) },
  );
  if (!r.headers.get("content-type")?.includes("json"))
    throw Error("请在本机启动 Overlay Studio 后导出视频。");
  return (await r.json()) as T;
}
/**
 * 服务端导出（库模式）没有本机输出目录：成品在 Juwei 站内，用户要拿到文件只能走浏览器下载。
 * 用一枚隐藏的 <a download> 触发，同源地址直接落进浏览器的「下载」文件夹。
 */
function downloadToLocal(url: string, filename?: string) {
  if (!url) return;
  const a = document.createElement("a");
  a.href = url;
  a.rel = "noopener";
  a.download = filename || "";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  a.remove();
}
/** 下载文件名：工程名 + 导出时刻，和桌面导出落盘的文件名习惯对齐 */
function downloadNameOf(projectName: string | undefined, url: string) {
  const pad = (n: number) => String(n).padStart(2, "0");
  const now = new Date();
  const base = String(projectName || "动效编排").trim().slice(0, 40) || "动效编排";
  const ext = /\.mov(\?|$)/i.test(url) ? "mov" : /\.mp4(\?|$)/i.test(url) ? "mp4" : "webm";
  return `${base} · ${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}${pad(now.getMinutes())}.${ext}`;
}

export function VideoExport(props: Props) {
  const { onBusy } = props;
  const [directory, setDirectory] = useState(() => stored("overlayStudioExportDir"));
  const [seconds, setSeconds] = useState(6);
  const [fps, setFps] = useState(props.document?.exportFps ?? 29.97);
  const [webm, setWebm] = useState(true),
    [fastPng, setFastPng] = useState(false);
  /** 默认只出 WebM 最终稿：MOV 留成可选，要进剪映时再勾回来 */
  const [includeMov, setIncludeMov] = useState(() => stored("overlayStudioIncludeMov") === "1");
  /**
   * 是否把参考视频（工程里导入的口播视频）垫在动效下面一起导出成 MP4。
   * 默认不勾：只出透明动效层（保留 alpha，便于叠到剪辑软件里）；勾上才额外合成不透明成片。
   */
  const [withRefVideo, setWithRefVideo] = useState(false);
  /** 当前工程有没有导入参考视频：没有的话这个勾选项置灰 */
  const hasRefVideo = Boolean(props.document?.previewVideo);
  /** 单独输出音效轨（-音效轨.m4a + 音效清单.txt）：默认关闭，因为音效已经混进成片 */
  const [sfxTrack, setSfxTrack] = useState(() => stored("overlayStudioSfxTrack") === "1");
  const [compat, setCompat] = useState(() => stored("overlayStudioExportCompatibilityMode") === "1");
  const [parallel, setParallel] = useState(false),
    [streaming, setStreaming] = useState(false);
  const [folderBusy, setFolderBusy] = useState(false),
    [error, setError] = useState("");
  const [running, setRunning] = useState(false),
    [cancelling, setCancelling] = useState(false);
  const [progress, setProgress] = useState<ExportProgressState | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  /** 资产库同步状态：空 / 同步中的提示 / 结果文字 */
  const [assetState, setAssetState] = useState("");
  /**
   * 库模式（嵌在 Juwei 页面里）走服务端导出：后端提交渲染、轮询、入库，
   * 关掉页面也不会断。这里只记任务号，进度由下面的轮询 effect 写。
   */
  const serverExport = props.embed && !!props.projectId;
  const [serverJob, setServerJob] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const pending = useRef(false),
    lastJob = useRef<Job | null>(null),
    restoreResult = useRef(false),
    observed = useRef(0);
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem("overlayStudioExportRetry");
      if (saved) {
        lastJob.current = JSON.parse(saved);
        restoreResult.current = true;
      }
    } catch {
      /* A manual export remains available if browser storage is full. */
    }
  }, []);
  useEffect(() => {
    onBusy(running);
  }, [running, onBusy]);
  useEffect(() => {
    if (!props.open) return;
    const el = dialog.current!;
    setError("");
    setFps(props.document?.exportFps ?? 29.97);
    el.showModal();
    let alive = true;
    if (!directory) {
      if (props.projectDir) setDirectory(props.projectDir);
      else
        request<{ dir: string }>("export-folder")
          .then((r) => {
            if (alive) setDirectory((old) => old || r.dir);
          })
          .catch((e) => {
            if (alive) setError(String(e));
          });
    }
    return () => {
      alive = false;
      el.close();
    };
    // The destination and FPS are initialized once whenever the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.open]);
  useEffect(() => {
    // 服务端导出有自己的任务号与轮询：这里再读本机 export-status 会把「别人那条」
    // 渲染任务的进度/结果混进来（渲染器是 busy 单例），所以库模式直接不参与。
    if (serverExport) return;
    let alive = true;
    async function poll() {
      try {
        const s = await request<
          ExportProgressState & { running: boolean; requestId?: string; result?: Result }
        >("export-status");
        if (!alive) return;
        if (s.running) {
          if (!pending.current && lastJob.current?.requestId !== s.requestId) forgetJob();
          observed.current = s.startedAt;
          setRunning(true);
          setProgress(s);
        } else if (
          !pending.current &&
          s.result &&
          ((observed.current !== 0 && observed.current === s.startedAt) ||
            (restoreResult.current && s.requestId && lastJob.current?.requestId === s.requestId))
        ) {
          restoreResult.current = false;
          observed.current = 0;
          setRunning(false);
          setCancelling(false);
          setResult(s.result);
        } else if (!pending.current && observed.current && !s.running) {
          observed.current = 0;
          setRunning(false);
          setCancelling(false);
          setResult({ ok: false, error: "导出服务已重新启动，请重新导出。" });
        }
      } catch {
        /* Keep the last known progress during a transient disconnect. */
      }
    }
    void poll();
    const timer = setInterval(poll, running ? 450 : 1800);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [running, serverExport]);
  /**
   * 导出成功 → 自动进 Juwei 资产库（只嵌在 Juwei 里时做，独立运行没有资产库可写）。
   * 上传失败不影响成片：成片早已落盘，这里只是把副本送到资产库，失败原因照实显示。
   */
  useEffect(() => {
    if (!serverJob) return;
    let alive = true;
    const tick = async () => {
      try {
        const res = await fetch(dataApiUrl("/api/exports/" + encodeURIComponent(serverJob)), { cache: "no-store" });
        const payload: any = await res.json().catch(() => null);
        const job = payload?.data;
        if (!alive || !job) return;
        if (job.status === "queued" || job.status === "running") {
          setRunning(true);
          // 映射成同一套进度视图：把 0-100 当成 x/100 帧，剩余时间照旧按已用时间估
          setProgress({
            stage: "frames",
            frame: Number(job.progress) || 0,
            total: 100,
            startedAt: Date.parse(job.startedAt) || Date.now(),
            framesAt: Date.now(),
          });
          return;
        }
        setRunning(false);
        if (job.status === "completed") {
          const link = String(job.url || "");
          const refUrl = String(job.refVideoUrl || "");
          setResult({ ok: true, webm: link || undefined, mp4: refUrl || undefined });
          setAssetState("已保存到资产库");
          // 服务端导出没有本机目录：出片后直接触发一次浏览器下载，文件落到用户的下载文件夹。
          // 勾了「将参考视频一起导出」时优先下带参考视频的 MP4 成片。
          const primary = refUrl || link;
          if (primary) downloadToLocal(primary, downloadNameOf(props.document?.projectName, primary));
        } else if (job.status === "cancelled") {
          setResult({ ok: false, cancelled: true, error: "已取消导出" });
        } else {
          setResult({ ok: false, error: String(job.error || "导出失败") });
        }
        setServerJob(null);
      } catch {
        /* 网络抖动：下一轮再来 */
      }
    };
    void tick();
    const timer = setInterval(tick, 2000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [serverJob]);
  useEffect(() => {
    if (!props.embed || !result?.ok || result.cancelled) return;
    // 服务端导出已经在后端把成品收进资产库了，这里不再重复上传
    if (serverExport) {
      setAssetState("已保存到资产库");
      return;
    }
    if (!result.webm && !result.mov) return;
    const format = result.webm ? "webm" : "mov";
    // 刷新页面后结果会被重放一次：同一条成片不重复入库
    const key = `overlayAssetSynced:${result.webm || result.mov}`;
    try {
      if (sessionStorage.getItem(key)) {
        setAssetState("已保存到资产库");
        return;
      }
    } catch {
      /* 隐私模式下存不了，就当没同步过 */
    }
    let alive = true;
    setAssetState("正在同步到资产库…");
    void syncExportedAsset({
      title: assetTitleOf(props.document?.projectName),
      format,
      poster: Boolean(result.poster),
    })
      .then((r) => {
        if (!alive) return;
        if (!r.ok) {
          setAssetState(`未同步到资产库：${r.error}`);
          return;
        }
        try {
          sessionStorage.setItem(key, "1");
        } catch {
          /* 存不了就算了，下次打开再同步一遍 */
        }
        setAssetState("已保存到资产库");
      })
      .catch((e) => {
        if (alive) setAssetState(`未同步到资产库：${String(e?.message || e)}`);
      });
    return () => {
      alive = false;
    };
    // 只跟着这一次导出结果走；embed / 工程名在同一次导出里不会变
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);
  useEffect(() => {
    if (!result) setAssetState("");
  }, [result]);
  function forgetJob() {
    restoreResult.current = false;
    lastJob.current = null;
    try {
      sessionStorage.removeItem("overlayStudioExportRetry");
    } catch {
      /* The in-memory state has already been cleared. */
    }
  }
  async function run(job: Job) {
    if (pending.current) return;
    restoreResult.current = false;
    pending.current = true;
    setError("");
    lastJob.current = job;
    try {
      sessionStorage.setItem("overlayStudioExportRetry", JSON.stringify(job));
    } catch {
      /* The current tab keeps the retry snapshot in memory. */
    }
    setResult(null);
    setProgress(null);
    setCancelling(false);
    setRunning(true);
    // 库模式：交给 Juwei 后端渲染（任务中心可见、关页面不中断），这里只拿任务号
    if (serverExport) {
      try {
        const response = await fetch(dataApiUrl(`/api/projects/${encodeURIComponent(props.projectId!)}/export`), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            doc: job.doc,
            duration: job.duration,
            fps: job.fps,
            scale: job.scale,
            speed: job.speed,
            videoScale: props.videoScale,
            posterAt: job.posterAt,
            sfxTrack: job.sfxTrack,
            withRefVideo: job.withRefVideo === true,
            format: job.outputs.includes("webm") ? "webm" : "mov",
          }),
        });
        const payload: any = await response.json().catch(() => null);
        if (!response.ok || Number(payload?.code) >= 400)
          throw Error(payload?.message || `提交导出失败（${response.status}）`);
        setServerJob(String(payload.data?.jobId || ""));
      } catch (e) {
        setResult({ ok: false, error: String(e) });
        setRunning(false);
      } finally {
        pending.current = false;
        observed.current = 0;
      }
      return;
    }
    try {
      setResult(await request<Result>("export", job));
    } catch (e) {
      setResult({ ok: false, error: String(e) });
    } finally {
      pending.current = false;
      observed.current = 0;
      setRunning(false);
      setCancelling(false);
    }
  }
  async function submit(onlySelected = false) {
    if (folderBusy || pending.current || running) return;
    setError("");
    setFolderBusy(true);
    try {
      // 服务端导出不需要本机可写目录：成品由后端落在自己那边
      const folder = serverExport
        ? { ok: true, dir: directory.trim() }
        : await request<{ ok: boolean; dir: string; error?: string }>("export-folder", {
            dir: directory.trim(),
          });
      if (!folder.ok) throw Error(folder.error || "无法写入保存文件夹");
      const selected = onlySelected ? props.selection : null;
      if (onlySelected && (!selected || !props.document)) throw Error("请先选中要导出的卡片");
      // 保留工程时间，供字幕、口播和变浅时刻使用。只有输出文件从第 0 帧开始。
      const doc = selected && props.document
        ? { ...props.document, cards: [selected] }
        : props.library
        ? {
            ...(props.document ?? { version: 1 as const }),
            srt: [],
            cards: [
              { id: "single", kind: props.effectId, start: 0, end: seconds, params: { ...props.params } },
            ],
          }
        : props.document;
      if (!doc?.cards.length) throw Error("请先添加卡片或打开编排");
      const duration = selected ? selected.end - selected.start : props.library
        ? seconds
        : Math.min(86400, Math.max(...doc.cards.map((c) => c.end)) + 0.5);
      const { reviewOrigin: _origin, ...renderDoc } = doc;
      const job: Job = {
        requestId: crypto.randomUUID(),
        mode: "timeline",
        doc: { ...renderDoc, videoScale: props.videoScale, exportFps: fps },
        duration,
        timelineStart: selected?.start,
        fps,
        scale: props.scale,
        speed: props.speed,
        outputDir: folder.dir,
        outputs: !includeMov ? ["webm"] : webm ? ["mov", "webm"] : ["mov"],
        fastPng,
        compatibilityMode: compat,
        parallelFrames: parallel,
        exportMode: streaming ? "stream" : "sequence",
        // 成片从第 0 帧开始，卡片时间要减掉导出起点
        posterAt: posterTimeOf(doc, duration, selected?.start ?? 0),
        sfxTrack,
        // 只有整工程导出才谈得上参考视频：单卡 / 效果库单特效导出不带
        withRefVideo: withRefVideo && !selected && !props.library && hasRefVideo,
      };
      remember("overlayStudioExportDir", folder.dir);
      setDirectory(folder.dir);
      props.close();
      props.onFps(fps);
      if (!props.library && !selected) props.onTimelineExport();
      void run(job);
    } catch (e) {
      setError(String(e));
    } finally {
      setFolderBusy(false);
    }
  }
  async function cancel() {
    setCancelling(true);
    // 服务端任务：取消排队中的直接生效；正在渲染的会顺带让渲染器停手
    if (serverExport && serverJob) {
      try {
        const response = await fetch(dataApiUrl(`/api/exports/${encodeURIComponent(serverJob)}/cancel`), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        });
        const payload: any = await response.json().catch(() => null);
        if (!response.ok || Number(payload?.code) >= 400)
          throw Error(payload?.message || `取消失败（${response.status}）`);
      } catch (e) {
        setCancelling(false);
        setError(String(e));
      }
      return;
    }
    try {
      const r = await request<Result>("export-cancel?startedAt=" + progress?.startedAt, {});
      if (!r.ok) throw Error(r.error);
    } catch (e) {
      setCancelling(false);
      setError(String(e));
    }
  }
  const meter = exportProgressView(progress);
  return (
    <>
      {props.open && (
        <dialog
          ref={dialog}
          className="tb-export-pop"
          aria-label="项目操作与导出"
          onClick={e => {
            const box = e.currentTarget.getBoundingClientRect();
            if (e.target === e.currentTarget && !folderBusy && (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom))
              props.close();
          }}
          onCancel={(e) => {
            e.preventDefault();
            if (!folderBusy) props.close();
          }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <div className="tb-export-actions">
              <button type="button" className="tb-export-json" disabled={!props.document || folderBusy}
                onClick={() => { props.close(); props.onExportJson(); }}>导出编排 JSON</button>
              <button type="button" className="tb-export-json" disabled={!props.document || folderBusy}
                onClick={() => { props.close(); props.onSaveProject(); }}>保存工程</button>
            </div>
            <div className="tb-export-title">导出透明动效层</div>
            {running && <p className="tb-export-note">正在导出视频，仍可保存工程或下载编排。</p>}
            <p className="tb-export-note">默认导出透明 WebM（体积小、可直接下载与入库资产库）。运镜卡会带上对应的口播画面。</p>
            <label className="tb-export-fps">
              <span>导出帧率</span>
              <select value={fps} onChange={(e) => setFps(Number(e.target.value))}>
                {[29.97, 30, 50, 60].map((n) => (
                  <option key={n} value={n}>
                    {n} fps
                  </option>
                ))}
              </select>
            </label>
            {!props.library && (
              <label
                className={`tb-export-ref${hasRefVideo ? "" : " is-disabled"}`}
                title={
                  hasRefVideo
                    ? "把工程里导入的参考视频垫在动效下面，一起导出成不透明的 MP4（H.264 + 参考视频原声）；不勾选则只导出透明动效层"
                    : "当前工程还没有导入参考视频（口播视频），无法一起导出"
                }
              >
                <input
                  type="checkbox"
                  checked={withRefVideo && hasRefVideo}
                  disabled={!hasRefVideo || folderBusy}
                  onChange={(e) => setWithRefVideo(e.target.checked)}
                />
                <span>将参考视频一起导出（MP4，H.264 + 原声）</span>
              </label>
            )}

            {props.library && (
              <label className="tb-export-duration" title={props.title}>
                <span>导出时长</span>
                <input type="range" min={2} max={15} step={1} value={seconds}
                  onChange={e => setSeconds(e.target.valueAsNumber)} />
                <b>{seconds} 秒</b>
              </label>
            )}
            {!serverExport && (
              <div className="tb-export-folder">
                <label htmlFor="export-path">输出文件夹</label>
                <input id="export-path" required title={directory} value={directory} onChange={e => setDirectory(e.target.value)} />
                <div className="tb-export-folder-actions">
                  <button
                    type="button"
                    disabled={folderBusy}
                    onClick={async () => {
                      setFolderBusy(true);
                      try {
                        const d = await request<{ dir?: string; cancelled?: boolean; error?: string }>(
                          "export-folder",
                          { initialDir: directory },
                        );
                        if (d.dir) setDirectory(d.dir);
                        else if (!d.cancelled) throw Error(d.error);
                      } catch (e) {
                        setError(String(e));
                      } finally {
                        setFolderBusy(false);
                      }
                    }}
                  >
                    浏览文件夹…
                  </button>
                </div>
              </div>
            )}
            {error && <p role="alert">{error}</p>}
            <button type="submit" className="tb-export-confirm" disabled={folderBusy || running || (!props.library && !props.document?.cards.length)}>
              {`导出透明 ${!includeMov ? "WebM" : webm ? "WebM + MOV" : "MOV"}${
                withRefVideo && hasRefVideo && !props.library ? " + 参考视频 MP4" : ""
              }`}
            </button>
            {props.selection && (
              <p className="tb-export-note">
                已选中 1 张卡（{props.selection.kind}）：上面的导出按钮导出整个工程（{props.document?.cards.length ?? 0} 张卡）。
              </p>
            )}
            {props.selection && (
              <button
                className="tb-export-json"
                type="button"
                disabled={folderBusy || running || (!serverExport && !directory.trim())}
                title="只渲染当前选中的这一张卡；工程里其它卡片不会出现在成片里。要导出全部卡片请点上面的导出按钮。"
                onClick={() => void submit(true)}
              >
                仅导出选中的这一张卡（{props.selection.kind} · {(props.selection.end - props.selection.start).toFixed(1)} 秒）
              </button>
            )}
            <details className="tb-export-submenu">
              <summary>高级导出选项 <span aria-hidden="true">⌄</span></summary>
              <div className="tb-export-submenu-body">
                <ExportOptions
                  includeMov={includeMov}
                  onIncludeMov={(v) => {
                    setIncludeMov(v);
                    if (!v) setWebm(true);
                    remember("overlayStudioIncludeMov", v ? "1" : "0");
                  }}
                  includeWebm={webm}
                  onIncludeWebm={setWebm}
                  includeSfxTrack={sfxTrack}
                  onIncludeSfxTrack={(v) => {
                    setSfxTrack(v);
                    remember("overlayStudioSfxTrack", v ? "1" : "0");
                  }}
                  compatibilityMode={compat}
                  onCompatibilityMode={(v) => {
                    setCompat(v);
                    remember("overlayStudioExportCompatibilityMode", v ? "1" : "0");
                  }}
                  fastPng={fastPng}
                  onFastPng={setFastPng}
                  parallelFrames={parallel}
                  onParallelFrames={setParallel}
                  streaming={streaming}
                  onStreaming={setStreaming}
                  disabled={folderBusy}
                />
              </div>
            </details>
            <button className="tb-export-close" type="button" disabled={folderBusy} onClick={props.close}>取消</button>
          </form>
        </dialog>
      )}
      {running && (
        <aside className="export-prog" aria-label="导出进度">
          <div className="export-prog-head">
            <strong>正在导出</strong>
            <button disabled={cancelling || !progress} onClick={() => void cancel()}>
              {cancelling ? "正在取消…" : "取消导出"}
            </button>
            <b>{meter.label}</b>
          </div>
          <progress aria-label="当前导出阶段" max={100} value={meter.pct ?? undefined} />
          <div className="export-prog-sub">{meter.text}</div>
          {error && <p role="alert">{error}</p>}
        </aside>
      )}
      {!running && result && (
        <aside className="export-result" role="status">
          <b>
            {result.cancelled
              ? "导出已取消"
              : result.ok
                ? result.mov
                  ? "导出完成"
                  : result.webm
                    ? "导出完成"
                    : "PNG 序列已保存"
                : "导出失败"}
          </b>
          {result.ok ? (
            <span>{[result.mp4, result.mov, result.webm, result.sfxAudio, result.dir].filter(Boolean).join("\n")}</span>
          ) : (
            !result.cancelled && <span>{exportFailureMessage(result)}</span>
          )}
          {result.ok && result.mp4 && <span>已导出带参考视频的 MP4 成片（H.264 + 原声）。</span>}
          {result.ok && !result.mov && !result.webm && !result.mp4 && <span>安装 FFmpeg 后可生成透明 MOV。</span>}
          {result.ok && result.webm && !result.mov && (
            <span>已导出透明 WebM（音效已混进成片）。需要剪映 / PR 直接导入时，可在「高级导出选项」开启透明 MOV。</span>
          )}
          {result.ok && props.embed && assetState && <span>{assetState}</span>}
          {serverExport && result.mp4 && (
            <button
              type="button"
              onClick={() => {
                const link = String(result.mp4 || "");
                downloadToLocal(link, downloadNameOf(props.document?.projectName, link));
              }}
            >
              下载成片 MP4
            </button>
          )}
          {serverExport && (result.webm || result.mov) && (
            <button
              type="button"
              onClick={() => {
                const link = String(result.webm || result.mov || "");
                downloadToLocal(link, downloadNameOf(props.document?.projectName, link));
              }}
            >
              {result.mp4 ? "下载透明动效层" : "下载到本地"}
            </button>
          )}
          {(result.mov || result.webm || result.mp4) && !serverExport && (
            <button
              onClick={async () => {
                try {
                  const d = await request<Result>("export-open", {});
                  if (!d.ok) throw Error(d.error);
                } catch (e) {
                  alert(String(e));
                }
              }}
            >
              打开输出文件夹
            </button>
          )}
          {!result.ok && (
            <button
              onClick={() => {
                if (lastJob.current) void run(lastJob.current);
                else props.onConfigure();
              }}
            >
              {lastJob.current ? "重试导出" : "选择导出设置"}
            </button>
          )}
          <button
            onClick={() => {
              forgetJob();
              setResult(null);
            }}
          >
            关闭
          </button>
        </aside>
      )}
    </>
  );
}
