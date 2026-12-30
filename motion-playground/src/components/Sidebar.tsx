import { effectLabels } from '../effects/labels';
import { useEffect, useMemo, useRef, useState } from "react";
import type { EffectDef, VisualTag } from "../effects/types";
import { VISUAL_TAGS } from "../effects/types";
import { REFINED_IDS } from "../effects/refinedIds";
import { isRecentlyAdded } from "../effects/recentAdded";
import { PROMO_URL } from "../promo";
import { ALL_PACKS, indexOf, matchesSearch, searchTerms } from "../effects/libraryIndex";
import { batchLabel, BATCH_OLD, TOPICS } from "../effects/topics";
import type { TopicName } from "../effects/topics";
import { kindColor } from "../effects/kindColor";
import type { OverlayDoc } from "../overlay/types";
import type { SrtLine } from "../overlay/srt";
import type { StudioTab } from "./TopBar";

interface SidebarProps {
  tab: StudioTab;
  effects: EffectDef<any>[];
  selectedId: string;
  onSelect: (id: string) => void;
  onReplay: () => void;
  overlay: OverlayDoc | null;
  selCardId: string | null;
  selSrtIndex: number | null;
  /** 侧边色块(doc.sideColor,仅 sketch):卡片左缘漫画感色带,自由选色,空 = 无 */
  sideColor: string;
  onSideColor: (c: string) => void;
  /** 字幕稿:点句跳转,标记有没有卡覆盖 */
  srt: SrtLine[] | null;
  captionsVisible: boolean;
  onCaptionsVisible: (visible: boolean) => void;
  curT: number;
  onImportSrt: (file: File | null) => void;
  /** 只清字幕稿,卡片不动(整条清空走 onClearOverlay) */
  onClearSrt: () => void;
  onEditSrtLine: (index: number, text: string) => void;
  onSelectSrtLine: (index: number) => void;
  onSelectCard: (id: string) => void;
  onClearOverlay: () => void;
  /** 传了就把「编辑台 / 效果库」切换放在面板顶部(嵌入外部站点时顶栏让给了返回与工程名) */
  onTab?: (tab: StudioTab) => void;
}

function fmtT(t: number) {
  const m = Math.floor(t / 60);
  const s = (t % 60).toFixed(1).padStart(4, "0");
  return `${m}:${s}`;
}

export function Sidebar({
  tab,
  effects,
  selectedId,
  onSelect,
  onReplay,
  overlay,
  selCardId,
  selSrtIndex,
  sideColor,
  onSideColor,
  srt,
  captionsVisible,
  onCaptionsVisible,
  curT,
  onImportSrt,
  onClearSrt,
  onEditSrtLine,
  onSelectSrtLine,
  onSelectCard,
  onClearOverlay,
  onTab,
}: SidebarProps) {
  const srtRef = useRef<HTMLInputElement>(null);
  const [editingSrt, setEditingSrt] = useState<number | null>(null);
  const [srtDraft, setSrtDraft] = useState("");
  const finishSrtEdit = (index: number, original: string) => {
    const next = srtDraft.trim();
    if (next && next !== original) onEditSrtLine(index, next);
    setEditingSrt(null);
  };
  // 编辑台左栏视图:卡片列表 / 字幕稿
  const [view, setView] = useState<"cards" | "srt">("cards");
  // 效果库搜索:按名字/kind/用途描述过滤
  const [fxQuery, setFxQuery] = useState("");
  // 三把筛子 + 两个辅助筛:内容大类 × 风格 × 批次,外加手感标签和「我的」。叠着用(取交集)
  const [fxTopic, setFxTopic] = useState<"" | TopicName>("");
  const [fxPack, setFxPack] = useState(""); // "" 全部 / "none" 通用卡 / 风格包 id
  const [fxBatch, setFxBatch] = useState(""); // "" 全部 / addedAt 日期 / BATCH_OLD
  const [fxTag, setFxTag] = useState<"" | VisualTag>("");
  const [fxMine, setFxMine] = useState<"" | "favorites" | "recent" | "refined">("");
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("overlayStudioFavoriteEffects") || "[]");
      return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === "string") : [];
    }
    catch { return []; }
  });
  const [recent, setRecent] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("overlayStudioRecentEffects") || "[]");
      return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === "string") : [];
    }
    catch { return []; }
  });
  // 分组收起 + 紧凑模式:卡全摊开要一直往下滑,两样都记在本机
  const [collapsedGroups, setCollapsedGroups] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("overlayStudioCollapsedGroups") || "[]");
      return Array.isArray(saved) ? saved.filter((t): t is string => typeof t === "string") : [];
    }
    catch { return []; }
  });
  const [fxCompact, setFxCompact] = useState(() => {
    try { return localStorage.getItem("overlayStudioFxCompact") === "1"; } catch { return false; }
  });
  const saveCollapsed = (next: string[]) => {
    setCollapsedGroups(next);
    try { localStorage.setItem("overlayStudioCollapsedGroups", JSON.stringify(next)); } catch { /* 无存储权限时仅保留会话 */ }
  };
  const toggleCompact = () => {
    setFxCompact((old) => {
      try { localStorage.setItem("overlayStudioFxCompact", old ? "0" : "1"); } catch { /* 同上 */ }
      return !old;
    });
  };
  const rememberEffect = (id: string) => {
    onSelect(id);
    setRecent((old) => {
      const next = [id, ...old.filter((item) => item !== id)].slice(0, 20);
      try { localStorage.setItem("overlayStudioRecentEffects", JSON.stringify(next)); } catch { /* 无存储权限时仅保留会话 */ }
      return next;
    });
  };
  const toggleFavorite = (id: string) => {
    setFavorites((old) => {
      const next = old.includes(id) ? old.filter((item) => item !== id) : [...old, id];
      try { localStorage.setItem("overlayStudioFavoriteEffects", JSON.stringify(next)); } catch { /* 同上 */ }
      return next;
    });
  };
  const clearFilters = () => {
    setFxTopic(""); setFxPack(""); setFxBatch(""); setFxTag(""); setFxMine(""); setFxQuery("");
  };
  const fxKw = fxQuery.trim().toLowerCase();
  const terms = useMemo(() => searchTerms(fxQuery), [fxQuery]);
  // 通用卡排在风格卡前面;同类保持卡库里的顺序(sort 是稳定的)
  const orderedEffects = useMemo(
    () => [...effects].sort((a, b) => (indexOf(a).pack ? 1 : 0) - (indexOf(b).pack ? 1 : 0)),
    [effects],
  );
  /** 这张卡过不过筛子;skip = 算某把筛子的计数时先不看它自己 */
  const passes = (e: EffectDef<any>, skip?: "topic" | "pack") => {
    const ix = indexOf(e);
    if (skip !== "pack" && fxPack && (fxPack === "none" ? ix.pack : ix.pack?.id !== fxPack)) return false;
    if (fxBatch && ix.batch !== fxBatch) return false;
    if (fxTag && !e.tags?.includes(fxTag)) return false;
    if (fxMine === "favorites" && !favorites.includes(e.id)) return false;
    if (fxMine === "recent" && !recent.includes(e.id)) return false;
    if (fxMine === "refined" && !REFINED_IDS.has(e.id)) return false;
    if (skip !== "topic" && fxTopic && ix.topic !== fxTopic && !ix.also.includes(fxTopic)) return false;
    return matchesSearch(e, terms);
  };
  const filterKey = [fxTopic, fxPack, fxBatch, fxTag, fxMine, fxQuery, favorites.join(), recent.join()].join("|");
  const topicCounts = useMemo(() => {
    const pool = orderedEffects.filter((e) => passes(e, "topic"));
    return Object.fromEntries(TOPICS.map((t) => [t.name, pool.filter((e) => indexOf(e).topic === t.name || indexOf(e).also.includes(t.name)).length]));
  }, [orderedEffects, filterKey]);
  // 批次:按加入日期新的在前,「更早」垫底;张数是整批的(不随筛选变,批次名才稳)
  const batches = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of effects) m.set(indexOf(e).batch, (m.get(indexOf(e).batch) ?? 0) + 1);
    return [...m.entries()].map(([date, count]) => ({ date, count }))
      .sort((a, b) => a.date === BATCH_OLD ? 1 : b.date === BATCH_OLD ? -1 : b.date.localeCompare(a.date));
  }, [effects]);
  type LibGroup = { title: string; effects: EffectDef<any>[] };
  // 渲染和键盘 ↑↓ 都走这份顺序:大类 → 用途组 → 卡。收藏 / 最近使用按自己的先后,只有一组
  const fxSections = useMemo(() => {
    const pool = orderedEffects.filter((e) => passes(e));
    if (fxMine === "favorites" || fxMine === "recent") {
      const ids = fxMine === "favorites" ? favorites : recent;
      const list = ids.map((id) => pool.find((e) => e.id === id)).filter((e): e is EffectDef<any> => !!e);
      return list.length ? [{ key: "", title: "", groups: [{ title: fxMine === "favorites" ? "我的收藏" : "最近使用", effects: list }] }] : [];
    }
    const secs: { key: string; title: string; groups: LibGroup[] }[] = [];
    for (const t of TOPICS) {
      if (fxTopic && t.name !== fxTopic) continue;
      const groups: LibGroup[] = t.groups
        .map((g) => ({ title: g as string, effects: pool.filter((e) => indexOf(e).usage === g) }))
        .filter((g) => g.effects.length > 0);
      // 一张卡只有一个主类;选了某大类时,挂了「也能讲」的卡排在最后一节
      if (fxTopic) {
        const also = pool.filter((e) => indexOf(e).topic !== t.name && indexOf(e).also.includes(t.name));
        if (also.length) groups.push({ title: `也能讲${t.name}`, effects: also });
      }
      if (groups.length) secs.push({ key: `§${t.name}`, title: t.name, groups });
    }
    // 兜底:check:topics 会拦,正常是空的;万一有,也别让卡消失
    const lost = fxTopic ? [] : pool.filter((e) => !indexOf(e).topic);
    if (lost.length) secs.push({ key: "§未归类", title: "未归类", groups: [{ title: "未归类", effects: lost }] });
    return secs;
  }, [orderedEffects, filterKey]);
  const fxTotal = fxSections.reduce((n, sec) => n + sec.groups.reduce((m, g) => m + g.effects.length, 0), 0);
  const anyFilter = !!(fxTopic || fxPack || fxBatch || fxTag || fxMine || fxKw);
  // 搜索 / 收藏 / 最近使用时不收起:那时要的是结果,不是目录
  const canCollapse = !fxKw && fxMine !== "favorites" && fxMine !== "recent";
  const isCollapsed = (title: string) => canCollapse && collapsedGroups.includes(title);
  const visibleGroups = (sec: { key: string; groups: LibGroup[] }) =>
    sec.key && isCollapsed(sec.key) ? [] : sec.groups.filter((g) => !isCollapsed(g.title));
  const fxListRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (tab === "library" && fxListRef.current) fxListRef.current.scrollTop = 0;
  }, [tab, fxTopic, fxKw, fxPack, fxBatch, fxTag, fxMine]);
  // 换筛子时,手上选中的卡不在结果里就选结果第一张(右边预览跟着换,和以前下拉框一样)
  useEffect(() => {
    if (tab !== "library") return;
    const ids = fxSections.flatMap((sec) => sec.groups).flatMap((g) => g.effects.map((x) => x.id));
    if (ids.length && !ids.includes(selectedId)) onSelect(ids[0]);
  }, [fxTopic, fxPack, fxBatch, fxTag, fxMine]);
  // ↑ ↓ = 上一张 / 下一张卡,两个模式都能用:
  // 效果库走过滤后的卡片库,编辑台走时间轴上的卡(和点一下一样,播放头跟着跳过去)。
  // 编辑台的「字幕稿」视图不接管方向键 —— 那儿没有"卡"这个东西。
  useEffect(() => {
    const inLib = tab === "library";
    if (!inLib && view !== "cards") return;
    const ids = inLib
      ? fxSections.flatMap(visibleGroups).flatMap((g) => g.effects.map((x) => x.id))
      : (overlay?.cards ?? []).map((c) => c.id);
    if (ids.length === 0) return;
    const curId = inLib ? selectedId : selCardId;
    const pick = inLib ? onSelect : onSelectCard;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
      const el = e.target as HTMLElement;
      // 搜索框是例外:搜完卡光标就留在框里,这时候按 ↑↓ 正是最想换卡的时刻。
      // 其余输入框(参数面板那些数字框)照旧让位 —— 那儿的 ↑↓ 是加减数值。
      const inFxSearch = el.closest(".fx-search") !== null;
      if (!inFxSearch && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName)))
        return;
      e.preventDefault(); // 否则浏览器会顺手滚一下列表
      const cur = ids.indexOf(curId ?? "");
      const next =
        cur < 0 ? 0 : Math.min(Math.max(cur + (e.key === "ArrowDown" ? 1 : -1), 0), ids.length - 1);
      if (ids[next] !== curId) pick(ids[next]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tab, view, fxSections, overlay, selectedId, selCardId, onSelect, onSelectCard, collapsedGroups, canCollapse]);
  // 选中的卡跟着滚进可视区(键盘连按时不会走丢;鼠标点的那张本来就在屏幕上,不会乱跳)
  useEffect(() => {
    fxListRef.current?.querySelector(".fx-item.is-on")?.scrollIntoView({ block: "nearest" });
  }, [tab, view, selectedId, selCardId]);

  return (
    <aside className="panel panel-left">
      {onTab && (
        <div className="side-mode" role="tablist" aria-label="工作模式">
          <button
            role="tab"
            aria-selected={tab === "edit"}
            className={`side-tab ${tab === "edit" ? "is-on" : ""}`}
            onClick={() => onTab("edit")}
          >
            编辑台
          </button>
          <button
            role="tab"
            aria-selected={tab === "library"}
            className={`side-tab ${tab === "library" ? "is-on" : ""}`}
            onClick={() => onTab("library")}
          >
            效果库
          </button>
        </div>
      )}
      {tab === "edit" ? (
        /* 编辑台:卡片列表 / 字幕稿 双视图 */
        <>
          <div className="side-tabs">
            <button
              className={`side-tab ${view === "cards" ? "is-on" : ""}`}
              onClick={() => setView("cards")}
            >
              卡片 {overlay?.cards.length ?? 0}
            </button>
            <button
              className={`side-tab ${view === "srt" ? "is-on" : ""}`}
              onClick={() => setView("srt")}
            >
              字幕稿 {srt?.length ?? 0}
            </button>
            {view === "srt" && srt && srt.length > 0 && (
              <div className="side-caption-toggle">
                <span>{captionsVisible ? "字幕显示" : "字幕关闭"}</span>
                <button
                  className={`switch ${captionsVisible ? "is-on" : ""}`}
                  role="switch"
                  aria-label="字幕显示"
                  aria-checked={captionsVisible}
                  onClick={() => onCaptionsVisible(!captionsVisible)}
                >
                  <span className="switch-knob" />
                </button>
              </div>
            )}
            {/* 只清字幕、卡片不动。隔壁「清空」清的是整条编排 —— 排好卡之后只想换字幕时,
                那个太狠了。不弹确认:一键就该是一键,误点了 ⌘Z 撤回。 */}
            {view === "srt" && srt && srt.length > 0 && (
              <button className="tl-clear" onClick={onClearSrt} title="只清字幕稿,卡片不动(可 ⌘Z 撤回)">
                清空字幕
              </button>
            )}
          </div>
          {view === "cards" && overlay && <details className="side-more"><summary>编排操作</summary><button onClick={onClearSrt}>只清字幕稿(卡片不动)</button><button onClick={onClearOverlay}>清空卡片与字幕稿</button></details>}
          <input
            ref={srtRef}
            type="file"
            accept=".srt"
            style={{ display: "none" }}
            onChange={(e) => {
              onImportSrt(e.target.files?.[0] ?? null);
              if (srtRef.current) srtRef.current.value = "";
            }}
          />
          {view === "cards" ? (
            <div className="fx-list" ref={fxListRef}>
              {overlay && overlay.cards.length > 0 ? (
                overlay.cards.map((c, i) => {
                  const def = effects.find((e) => e.id === c.kind);
                  const labels = effectLabels(def, c.kind);
                  return (
                    <button
                      key={c.id}
                      className={`fx-item fx-item--row ${c.id === selCardId ? "is-on" : ""}`}
                      onClick={() => onSelectCard(c.id)}
                    >
                      <span className="fx-idx">{String(i + 1).padStart(2, "0")}</span>
                      <span className="fx-meta">
                        <span className="fx-name">
                          <i className="fx-dot" style={{ background: kindColor(c.kind) }} />
                          {labels.zh}
                        </span>
                        <span className="fx-name-en">{labels.en}</span>
                      </span>
                      <span className="fx-time">
                        {fmtT(c.start)}–{fmtT(c.end)}
                      </span>
                    </button>
                  );
                })
              ) : (
                <div className="fx-empty">
                  还没有卡片。
                  <br />📥 导入 Skill 生成的 JSON,
                  <br />或去 ✨ 效果库挑一张 ➕ 加进来。
                </div>
              )}
            </div>
          ) : (
            <div className="fx-list">
              {srt && srt.length > 0 ? (
                srt.map((line, i) => {
                  const now = curT >= line.start && curT < line.end;
                  const covered = overlay?.cards.some(
                    (c) => c.start < line.end && c.end > line.start,
                  );
                  if (editingSrt === i) {
                    return (
                      <div key={i} className={`srt-line is-editing ${now ? "is-now" : ""}`}>
                        <span className="srt-time">
                          {fmtT(line.start)}
                          <span className={`srt-dot ${covered ? "is-covered" : ""}`} />
                        </span>
                        <input
                          className="srt-edit-input"
                          value={srtDraft}
                          autoFocus
                          aria-label={`修改 ${fmtT(line.start)} 的字幕`}
                          onChange={(e) => setSrtDraft(e.target.value)}
                          onFocus={(e) => e.currentTarget.select()}
                          onBlur={() => finishSrtEdit(i, line.text)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") e.currentTarget.blur();
                            if (e.key === "Escape") {
                              setSrtDraft(line.text);
                              setEditingSrt(null);
                            }
                          }}
                        />
                      </div>
                    );
                  }
                  return (
                    <button
                      key={i}
                      className={`srt-line ${now ? "is-now" : ""} ${selSrtIndex === i ? "is-selected" : ""}`}
                      onClick={() => onSelectSrtLine(i)}
                      onDoubleClick={() => {
                        setSrtDraft(line.text);
                        setEditingSrt(i);
                      }}
                      title={`${covered ? "这句已有卡覆盖" : "这句还没有卡"}；单击在右侧调样式，双击快速改文字`}
                    >
                      <span className="srt-time">
                        {fmtT(line.start)}
                        <span className={`srt-dot ${covered ? "is-covered" : ""}`} />
                      </span>
                      <span className="srt-text">{line.text}</span>
                    </button>
                  );
                })
              ) : (
                <div className="fx-empty">
                  还没有字幕稿。
                  <br />
                  <button
                    className="video-btn"
                    style={{ marginTop: 10 }}
                    onClick={() => srtRef.current?.click()}
                  >
                    📄 导入 SRT
                  </button>
                  <br />
                  (或直接把 .srt 拖进窗口)
                  <br />
                  点一句就跳到那个时间;
                  <br />
                  亮点 = 这句已有卡覆盖。
                </div>
              )}
            </div>
          )}
        </>
      ) : (
        <>
          <div className="panel-title">效果库 <span className="panel-sub">点击选用</span></div>

          <div className="fx-search">
            <input
              className="ctrl-input"
              type="search"
              placeholder="🔍 搜卡片:卡名 / 用途 / 口播说法,如 数据卡、涨了、财经 占比"
              title="空格隔开 = 几个词都要有。能搜卡名、介绍、风格包、内容大类、手感、批次名"
              value={fxQuery}
              onChange={(e) => setFxQuery(e.target.value)}
            />
          </div>
          <div className="fx-filters">
            <div className="fx-filter-row">
              <span className="fx-filter-label">内容</span>
              <div className="fx-chips">
                <button type="button" className={`fx-chip ${fxTopic ? "" : "is-on"}`} onClick={() => setFxTopic("")}>全部</button>
                {TOPICS.map((t) => (
                  <button
                    type="button"
                    key={t.name}
                    className={`fx-chip ${fxTopic === t.name ? "is-on" : ""}`}
                    title={t.groups.join(" / ")}
                    onClick={() => setFxTopic(fxTopic === t.name ? "" : t.name)}
                  >
                    {t.name}<span className="fx-chip-n">{topicCounts[t.name]}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="fx-filter-selects">
              <label className="fx-category">
                <span>风格</span>
                {/* 值带 pack: 前缀:verify-doodle / verify-semantic-packs 等脚本按 'pack:<id>' 选风格包 */}
                <select className="ctrl-input kind-select" value={fxPack ? `pack:${fxPack}` : ""} onChange={(e) => setFxPack(e.target.value.replace(/^pack:/, ""))}>
                  <option value="">全部风格</option>
                  <option value="pack:none">通用卡(不属于风格包)</option>
                  {ALL_PACKS.map((pack) => <option value={`pack:${pack.id}`} key={pack.id}>{pack.name}</option>)}
                </select>
              </label>
              <label className="fx-category">
                <span>加入批次</span>
                <select className="ctrl-input kind-select" value={fxBatch} onChange={(e) => setFxBatch(e.target.value)}>
                  <option value="">全部时间</option>
                  {batches.map((b) => <option value={b.date} key={b.date}>{batchLabel(b.date, b.count)}</option>)}
                </select>
              </label>
              <label className="fx-category">
                <span>手感</span>
                <select className="ctrl-input kind-select" value={fxTag} onChange={(e) => setFxTag(e.target.value as VisualTag | "")}>
                  <option value="">全部手感</option>
                  {(Object.keys(VISUAL_TAGS) as VisualTag[]).map((t) => (
                    <option key={t} value={t} title={VISUAL_TAGS[t]}>{t}</option>
                  ))}
                </select>
              </label>
              <label className="fx-category">
                <span>我的</span>
                <select className="ctrl-input kind-select" value={fxMine} onChange={(e) => setFxMine(e.target.value as typeof fxMine)}>
                  <option value="">不限</option>
                  <option value="favorites">★ 收藏（{favorites.length}）</option>
                  <option value="recent">最近使用（{recent.length}）</option>
                  <option value="refined" title="开顶栏「醒目」后走精修版新动效的卡">✦ 精修版（{effects.filter((e) => REFINED_IDS.has(e.id)).length}）</option>
                </select>
              </label>
            </div>
            <div className="fx-filter-summary">
              <span>{anyFilter ? `符合条件 ${fxTotal} 张` : `全部 ${effects.length} 张`}</span>
              {anyFilter && <button type="button" onClick={clearFilters}>✕ 清空筛选</button>}
            </div>
          </div>
          <div className="fx-view-bar">
            {canCollapse && fxSections.length > 1 && (
              <button
                type="button"
                title="收起后只剩大类标题,点哪类展开哪类"
                onClick={() => saveCollapsed(fxSections.every((sec) => collapsedGroups.includes(sec.key)) ? [] : fxSections.map((sec) => sec.key))}
              >
                {fxSections.every((sec) => collapsedGroups.includes(sec.key)) ? "全部展开" : "全部收起"}
              </button>
            )}
            <button type="button" className={fxCompact ? "is-on" : ""} aria-pressed={fxCompact} onClick={toggleCompact} title="每张卡只留一行名字,鼠标停在卡上看介绍">
              紧凑
            </button>
          </div>
          <div className={`fx-list ${fxCompact ? "is-compact" : ""}`} ref={fxListRef}>
            {(() => {
              if (fxSections.length === 0)
                return <div className="fx-empty">{fxMine === "favorites" && favorites.length === 0 ? "还没有收藏。点卡片右侧的 ☆ 即可加入收藏。" : fxMine === "recent" && recent.length === 0 ? "最近使用为空。点击一张卡片后会出现在这里。" : fxQuery
                  ? `没有匹配「${fxQuery}」的卡片,换个词或点「清空筛选」试试`
                  : "这几个条件叠在一起没有卡,点「清空筛选」或换一个条件"}</div>;
              let idx = 0;
              return fxSections.map((sec) => (
                <div className="fx-section" key={sec.key || "shelf"}>
                  {sec.key && (canCollapse ? (
                    <button
                      type="button"
                      className="fx-section-title"
                      aria-expanded={!isCollapsed(sec.key)}
                      onClick={() => saveCollapsed(isCollapsed(sec.key) ? collapsedGroups.filter((t) => t !== sec.key) : [...collapsedGroups, sec.key])}
                    >
                      <span><i className="fx-group-caret">{isCollapsed(sec.key) ? "▸" : "▾"}</i>{sec.title}</span>
                      <span className="fx-group-count">{sec.groups.reduce((n, g) => n + g.effects.length, 0)}</span>
                    </button>
                  ) : (
                    <div className="fx-section-title">
                      <span>{sec.title}</span>
                      <span className="fx-group-count">{sec.groups.reduce((n, g) => n + g.effects.length, 0)}</span>
                    </div>
                  ))}
                  {sec.key && isCollapsed(sec.key) ? null : sec.groups.map((g) => (
                <div className="fx-group" key={g.title}>
                  {canCollapse ? (
                    <button
                      type="button"
                      className="fx-group-title fx-group-toggle"
                      aria-expanded={!isCollapsed(g.title)}
                      onClick={() => saveCollapsed(isCollapsed(g.title) ? collapsedGroups.filter((t) => t !== g.title) : [...collapsedGroups, g.title])}
                    >
                      <span><i className="fx-group-caret">{isCollapsed(g.title) ? "▸" : "▾"}</i>{g.title}</span>
                      <span className="fx-group-count">{g.effects.length}</span>
                    </button>
                  ) : (
                    <div className="fx-group-title">
                      {g.title}
                      <span className="fx-group-count">{g.effects.length}</span>
                    </div>
                  )}
                  {isCollapsed(g.title) ? null : g.effects.map((e) => {
                    idx += 1;
                    const labels = effectLabels(e, e.id);
                    const ix = indexOf(e);
                    return (
                      <div className="fx-library-row" key={e.id}>
                      <button
                        key={e.id}
                        className={`fx-item ${e.id === selectedId ? "is-on" : ""}`}
                        onClick={() => rememberEffect(e.id)}
                        title={fxCompact ? `${labels.en} · ${e.description}` : undefined}
                      >
                        <span className="fx-idx">{String(idx).padStart(2, "0")}</span>
                        <span className="fx-meta">
                          <span className="fx-name">
                            <i className="fx-dot" style={{ background: kindColor(e.id) }} />
                            {labels.zh}
                            {ix.pack && !fxPack && <span className="fx-badge">{ix.pack.name.split(" · ")[0]}</span>}
                            {isRecentlyAdded(e) && <span className="fx-badge is-new" title={`${e.addedAt} 加入`}>新 {e.addedAt!.slice(5)}</span>}
                            {g.title.startsWith("也能讲") && ix.usage && <span className="fx-badge" title="这张卡的主类">原在{ix.usage}</span>}
                          </span>
                          <span className="fx-name-en">{labels.en}</span>
                          <span className="fx-desc">{e.description}</span>
                          {e.stylePack && <span className="fx-pack-variants">{e.stylePack.variants.map((v) => v.label).join(" / ")}</span>}
                          {e.tags?.length ? (
                            <span className="fx-tags">
                              {e.tags.map((t) => (
                                <span
                                  key={t}
                                  className={`fx-tag ${fxTag === t ? "is-on" : ""}`}
                                  role="button"
                                  tabIndex={-1}
                                  title={`只看「${t}」的卡`}
                                  onClick={(ev) => {
                                    ev.stopPropagation();
                                    setFxTag(fxTag === t ? "" : t);
                                  }}
                                >
                                  {t}
                                </span>
                              ))}
                            </span>
                          ) : null}
                        </span>
                      </button>
                      <button className={`fx-favorite ${favorites.includes(e.id) ? "is-on" : ""}`} onClick={() => toggleFavorite(e.id)} aria-label={`${favorites.includes(e.id) ? "取消收藏" : "收藏"} ${labels.zh}`} title={favorites.includes(e.id) ? "取消收藏" : "收藏"}>{favorites.includes(e.id) ? "★" : "☆"}</button>
                      </div>
                    );
                  })}
                </div>
                  ))}
                </div>
              ));
            })()}
            {/* 列表末尾的入口:人正在翻卡、正在找"有没有更合适的表达"的时候才遇到。
                搜索状态下不出现 —— 那时他要的是某一张具体的卡,不是版本对比。
                地址为空(专业版 / dev)时整块不渲染。 */}
            {PROMO_URL && !fxQuery ? (
              <a className="fx-promo" href={PROMO_URL} target="_blank" rel="noreferrer">
                <span className="fx-promo-t">没找到想要的表达?</span>
                <span className="fx-promo-d">
                  这一份是基础版。专业版有更多动效卡、更懂内容的 AI 编排,也可以直接找作者聊 —— 去官网看 ↗
                </span>
              </a>
            ) : null}
          </div>
        </>
      )}

      {(tab === "library" || overlay?.style === "sketch") && <div className="sidebar-foot">
        {tab === "library" && (
          <button className="play-btn" onClick={onReplay}>
            <span className="play-tri" /> 重放动画
          </button>
        )}

        {/* 侧边色块(仅手绘白卡):卡片左缘一道漫画感色带,颜色自由选,JumpFromPaper 味 */}
        {tab === "edit" && overlay?.style === "sketch" && (
          <label className="ctrl">
            <div className="ctrl-head">
              <span>侧边色块(漫画感)</span>
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input
                type="color"
                value={sideColor || "#f09a3e"}
                onChange={(e) => onSideColor(e.target.value)}
                style={{ width: 44, height: 28, padding: 0, border: "none", background: "none", cursor: "pointer" }}
              />
              <button
                className={`seg-btn ${sideColor ? "" : "is-on"}`}
                onClick={(e) => {
                  e.preventDefault();
                  onSideColor("");
                }}
              >
                无色块
              </button>
            </div>
          </label>
        )}

      </div>}
    </aside>
  );
}
