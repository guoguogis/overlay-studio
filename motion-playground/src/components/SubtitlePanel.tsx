import { resolvedSrtStyle, type SrtLine, type SrtLineStyle } from "../overlay/srt";

interface SubtitlePanelProps {
  line: SrtLine;
  index: number;
  onTextChange: (text: string) => void;
  onStyleChange: (patch: Partial<SrtLineStyle>) => void;
  onApplyAll: () => void;
}

function formatTime(t: number) {
  const m = Math.floor(t / 60);
  const s = (t % 60).toFixed(1).padStart(4, "0");
  return `${m}:${s}`;
}

export function SubtitlePanel({
  line,
  index,
  onTextChange,
  onStyleChange,
  onApplyAll,
}: SubtitlePanelProps) {
  const style = resolvedSrtStyle(line);
  return (
    <aside className="panel panel-right subtitle-panel">
      <div className="pp-head">
        <span className="pp-kicker">单句字幕 · {String(index + 1).padStart(2, "0")}</span>
        <span className="pp-name">
          {formatTime(line.start)}–{formatTime(line.end)}
          <em>修改只影响当前这句</em>
        </span>
      </div>

      <div className="ctrl-list subtitle-controls">
        <label className="ctrl subtitle-text-control">
          <span className="ctrl-head"><span>字幕文字</span></span>
          <textarea
            className="ctrl-input"
            rows={3}
            value={line.text}
            onChange={(e) => onTextChange(e.target.value)}
          />
        </label>

        <div className="subtitle-section-title">位置与大小 <small>LAYOUT</small></div>
        <label className="ctrl">
          <span className="ctrl-head"><span>水平位置</span><b>{style.offsetX}px</b></span>
          <input type="range" min={-800} max={800} step={5} value={style.offsetX}
            onChange={(e) => onStyleChange({ offsetX: Number(e.target.value) })} />
        </label>
        <label className="ctrl">
          <span className="ctrl-head"><span>垂直位置</span><b>{style.offsetY}px</b></span>
          <input type="range" min={-700} max={700} step={5} value={style.offsetY}
            onChange={(e) => onStyleChange({ offsetY: Number(e.target.value) })} />
        </label>
        <label className="ctrl">
          <span className="ctrl-head"><span>字体大小</span><b>{style.captionSize}px</b></span>
          <input type="range" min={20} max={120} step={1} value={style.captionSize}
            onChange={(e) => onStyleChange({ captionSize: Number(e.target.value) })} />
        </label>

        <div className="subtitle-section-title">颜色与描边 <small>STYLE</small></div>
        <label className="ctrl subtitle-color-control">
          <span className="ctrl-head"><span>字幕颜色</span><b>{style.textColor}</b></span>
          <input type="color" value={style.textColor}
            onChange={(e) => onStyleChange({ textColor: e.target.value })} />
        </label>
        <label className="subtitle-toggle-row">
          <span>显示底板</span>
          <button
            type="button"
            className={`switch ${style.surface ? "is-on" : ""}`}
            role="switch"
            aria-label="显示底板"
            aria-checked={style.surface}
            onClick={() => onStyleChange({ surface: !style.surface })}
          >
            <span className="switch-knob" />
          </button>
        </label>
        <label className="subtitle-toggle-row">
          <span>显示描边</span>
          <button
            type="button"
            className={`switch ${style.strokeOn ? "is-on" : ""}`}
            role="switch"
            aria-checked={style.strokeOn}
            onClick={() => onStyleChange({ strokeOn: !style.strokeOn })}
          >
            <span className="switch-knob" />
          </button>
        </label>
        <label className={`ctrl subtitle-color-control ${style.strokeOn ? "" : "is-disabled"}`}>
          <span className="ctrl-head"><span>描边颜色</span><b>{style.strokeColor}</b></span>
          <input type="color" value={style.strokeColor} disabled={!style.strokeOn}
            onChange={(e) => onStyleChange({ strokeColor: e.target.value })} />
        </label>
        <label className={`ctrl ${style.strokeOn ? "" : "is-disabled"}`}>
          <span className="ctrl-head"><span>描边宽度</span><b>{style.strokeW}px</b></span>
          <input type="range" min={1} max={8} step={0.5} value={style.strokeW} disabled={!style.strokeOn}
            onChange={(e) => onStyleChange({ strokeW: Number(e.target.value) })} />
        </label>

        <button className="video-btn subtitle-apply-all" type="button" onClick={onApplyAll}>
          应用当前样式到全部字幕
        </button>
        <p className="subtitle-apply-hint">只同步位置、大小、颜色、底板和描边，不会覆盖其他字幕的文字。</p>
      </div>
    </aside>
  );
}
