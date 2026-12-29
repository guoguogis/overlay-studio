import { useEffect, useRef, useState } from "react";
import { formatStops, parseStopInput, routePoint, resizeStops, type TourStop } from "../effects/hud/demoTourRoute";
import "./DemoTourRouteControl.css";

interface Props {
  params: { stops?: string; imgSrc?: string; videoSrc?: string; clipStart?: number; markZoom?: number; stopNames?: string; routeEdit?: boolean };
  ratio?: string;
  onChange: (key: string, value: unknown) => void;
  onChangeMany?: (patch: Record<string, unknown>) => void;
}

export function DemoTourRouteControl({ params, ratio, onChange, onChangeMany }: Props) {
  const stops = parseStopInput(params.stops ?? "");
  const [selected, setSelected] = useState<number | null>(null);
  const [failedSource, setFailedSource] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  const source = params.imgSrc || params.videoSrc || "";
  const available = !!source && failedSource !== source;
  const active = selected !== null && selected < stops.length ? selected : null;
  const zoom = Math.max(1, Math.min(3, Number(params.markZoom) || 1.6));
  const aspect = ratio === "v" ? "9 / 16" : ratio === "4:3" ? "4 / 3" : "16 / 9";

  useEffect(() => {
    if (video.current?.readyState && !params.imgSrc) video.current.currentTime = Math.max(0, Number(params.clipStart) || 0);
  }, [params.clipStart, params.imgSrc, params.videoSrc]);

  const save = (next: TourStop[], names?: string[]) => {
    const patch = { stops: formatStops(next), ...(names ? { stopNames: names.join("\n") } : {}) };
    if (onChangeMany) onChangeMany(patch);
    else Object.entries(patch).forEach(([key, value]) => onChange(key, value));
  };
  const names = String(params.stopNames ?? "").split("\n");
  const remove = (index: number) => {
    save(stops.filter((_, i) => i !== index), params.stopNames ? names.filter((_, i) => i !== index) : undefined);
    setSelected(active === index ? null : active !== null && active > index ? active - 1 : active);
  };

  return <section className="ctrl tour-route-control" data-control="stops">
    <div className="ctrl-head"><span>巡览路线</span><span className="ctrl-val">{stops.length} 处</span></div>
    <label className="tour-route-count">巡览点数
      <input className="ctrl-input" type="number" min={0} max={99} step={1} aria-label="巡览点数"
        value={stops.length} onChange={event => {
          if (!event.target.value) return;
          const count = Math.max(0, Math.min(99, Math.trunc(Number(event.target.value) || 0)));
          save(resizeStops(stops, count, zoom), params.stopNames && count < stops.length ? names.slice(0, count) : undefined);
          setSelected(count > stops.length ? stops.length : null);
        }} />
    </label>
    <small className="ctrl-hint">点击图片添加巡览点；选中某一处后，再点击图片修改位置。</small>
    <div className={`tour-route-preview${available ? "" : " is-empty"}`} style={{ aspectRatio: aspect }}>
      {params.imgSrc ? <img key={source} src={source} alt="巡览路线图片" draggable={false} onError={() => setFailedSource(source)} />
        : params.videoSrc ? <video key={source} ref={video} src={source} muted playsInline preload="auto"
          onError={() => setFailedSource(source)} onLoadedMetadata={event => {
            event.currentTarget.currentTime = Math.max(0, Math.min(Number(params.clipStart) || 0, Math.max(0, event.currentTarget.duration - .01)));
          }} /> : null}
      {available ? <>
        <button type="button" className="tour-route-hit" aria-label={active === null ? "点击图片添加巡览点" : `点击图片重新设置第 ${active + 1} 处`}
          onClick={event => {
            const rect = event.currentTarget.getBoundingClientRect();
            const point = routePoint(event.detail === 0 ? .5 : (event.clientX - rect.left) / rect.width, event.detail === 0 ? .5 : (event.clientY - rect.top) / rect.height, active === null ? zoom : stops[active].z);
            save(active === null ? [...stops, point] : stops.map((stop, i) => i === active ? point : stop));
            setSelected(null);
          }} />
        <svg className="tour-route-path" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <polyline points={stops.map(stop => `${50 + stop.x},${50 + stop.y}`).join(" ")} />
        </svg>
        {stops.map((stop, i) => <button type="button" key={i} className={`tour-route-marker${active === i ? " is-selected" : ""}`}
          style={{ left: `${Math.max(0, Math.min(100, 50 + stop.x))}%`, top: `${Math.max(0, Math.min(100, 50 + stop.y))}%` }}
          aria-label={`选中第 ${i + 1} 处`} onClick={() => setSelected(i)}>{i + 1}</button>)}
      </> : <div className="tour-route-empty">{source ? "素材加载失败，请检查图片或录屏路径" : "先上传截图或录屏，再点击这里设置路线"}</div>}
    </div>
    <div className="tour-route-actions">
      <button type="button" className="video-btn" aria-pressed={active === null} disabled={!available} onClick={() => setSelected(null)}>＋ 点击添加</button>
      <button type="button" className="video-btn" disabled={!stops.length} onClick={() => { save([], params.stopNames ? [] : undefined); setSelected(null); }}>清空路线</button>
    </div>
    <small className="ctrl-hint" role="status">{active === null ? "按点击顺序巡览，坐标会自动保存。" : `正在设置第 ${active + 1} 处：点击图片选择新位置。`}</small>
    <div className="tour-route-list">
      {stops.map((stop, i) => <div className={`tour-route-row${active === i ? " is-selected" : ""}`} key={i}>
        <button type="button" className="video-btn tour-route-select" title={`重新设置第 ${i + 1} 处的位置`} aria-pressed={active === i} onClick={() => setSelected(i)}>第 {i + 1} 处</button>
        <label className="tour-route-zoom">放大
          <input className="ctrl-input" type="number" aria-label={`第 ${i + 1} 处放大倍率`} min={1} max={3} step={.1} value={stop.z}
            onChange={event => { if (event.target.value) save(stops.map((s, index) => index === i ? { ...s, z: Math.max(1, Math.min(3, Number(event.target.value) || 1)) } : s)); }} />×
        </label>
        <button type="button" className="video-btn" aria-label={`删除第 ${i + 1} 处`} onClick={() => remove(i)}>删除</button>
      </div>)}
    </div>
    <details className="tour-route-advanced"><summary>坐标微调</summary>
      <textarea className="ctrl-input" rows={4} aria-label="巡览路线坐标" value={params.stops ?? ""} onChange={event => { onChange("stops", event.target.value); setSelected(null); }} />
      <small className="ctrl-hint">每行一处：横向偏移、纵向偏移、放大倍率。</small>
    </details>
  </section>;
}
