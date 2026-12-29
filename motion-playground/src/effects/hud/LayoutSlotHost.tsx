import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useStageSize } from "../../stage";
import { layoutShotClock, layoutShotFrame } from "./layoutGeom";

type Card = { kind: string; start?: number; end?: number; params: Record<string, unknown> };

/** 当前时刻在场的版式卡:同时有两张(接下一张的交接瞬间)取后开始的那张 */
export function activeLayoutShot<C extends Card>(cards: C[], t: number | undefined): C | undefined {
  let best: C | undefined;
  for (const c of cards) {
    if (c.kind !== "layout-shot") continue;
    if (t !== undefined && t < (c.start ?? 0) - 0.05) continue;
    if (!best || (c.start ?? 0) >= (best.start ?? 0)) best = c;
  }
  return best;
}

type Rect = { x: number; y: number; w: number; h: number };

/** 卡片真正有内容的那块(画布坐标):铺满画布的外壳往里钻,display:contents 的壳跳过 */
function contentRect(root: HTMLElement, W: number, H: number): Rect | null {
  const rr = root.getBoundingClientRect();
  const k = rr.width / W || 1;
  let box: Rect | null = null;
  const add = (r: Rect) => {
    if (r.w < 2 || r.h < 2) return;
    if (!box) box = { ...r };
    else {
      const x2 = Math.max(box.x + box.w, r.x + r.w);
      const y2 = Math.max(box.y + box.h, r.y + r.h);
      box.x = Math.min(box.x, r.x);
      box.y = Math.min(box.y, r.y);
      box.w = x2 - box.x;
      box.h = y2 - box.y;
    }
  };
  const walk = (el: Element, depth: number) => {
    for (const c of Array.from(el.children) as HTMLElement[]) {
      if (getComputedStyle(c).display === "contents") {
        if (depth < 6) walk(c, depth + 1);
        continue;
      }
      const cr = c.getBoundingClientRect();
      const r = { x: (cr.left - rr.left) / k, y: (cr.top - rr.top) / k, w: cr.width / k, h: cr.height / k };
      if (r.w * r.h > W * H * 0.6 && depth < 6 && c.children.length) walk(c, depth + 1);
      else add(r);
    }
  };
  walk(root, 0);
  return box;
}

/** 框底色 → 卡片该用亮色还是暗色的字 */
function slotTheme(shot: Card): "light" | "dark" {
  const bg = shot.params.bg;
  if (bg === "dark") return "dark";
  if (bg === "theme") return (Number(shot.params.bgLightness) || 0) >= 50 ? "light" : "dark";
  return "light";
}

/**
 * 放进分屏框:卡片照常按整张画布排版,再把它「有内容的那块」缩放进版式卡的 A / B 框,
 * 框怎么滑、怎么变形它就跟着走,超出框的部分裁掉。
 * 参数(每张叠加卡通用):inSlot = "a" | "b";slotZoom(%)再放大;slotFx / slotFy(%)取景偏移。
 * 取景量的是带 transform 的真实位置,进场动画里会跟着变;卡片进场 0.9 秒后定住,之后不再变。
 * 字色跟框底色走(浅框深字、深框浅字),卡片原来的亮/暗是按铺满画面挑的,进框后不适用。
 */
export function LayoutSlotHost({ params, shot, t, start, children }: { params: Record<string, unknown>; shot?: Card; t?: number; start?: number; children: ReactNode }) {
  const { w: W, h: H } = useStageSize();
  const stageRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<Rect | null>(null);
  const measuredKey = useRef<string | null>(null);
  // 冻结的是同一份内容的进场取景；暂停时改参数或画幅仍须重新测量。
  const fitKey = JSON.stringify([W, H, start, params]);
  const want = params.inSlot as string | undefined;
  const on = !!want && !!shot && shot.kind === "layout-shot";
  useLayoutEffect(() => {
    if (!on || !stageRef.current) return;
    const changed = measuredKey.current !== fitKey;
    if (fit && !changed && t !== undefined && t - (start ?? 0) >= 0.9) return;
    const r = contentRect(stageRef.current, W, H);
    if (!r) return;
    measuredKey.current = fitKey;
    if (changed || !fit || Math.abs(r.x - fit.x) + Math.abs(r.y - fit.y) + Math.abs(r.w - fit.w) + Math.abs(r.h - fit.h) > 4) setFit(r);
  });
  if (!on) return <>{children}</>;
  const { elapsed, toEnd } = layoutShotClock(t, shot!.start, shot!.end, Infinity);
  const f = layoutShotFrame(shot!.params, W, H, elapsed, toEnd);
  // 版式里没有 B 框(一分二、大板)就落进 A 框
  const s = f.slots.find((x) => x.slot === want) ?? f.slots[0];
  if (!s) return <>{children}</>;
  const [x, y, bw, bh, r] = s.box;
  const c = fit ?? { x: 0, y: 0, w: W, h: H };
  // 内容块四周留 8% 的边,再乘用户的放大
  const k = Math.min((bw * 0.84) / c.w, (bh * 0.84) / c.h, 3) * Math.max(1, (Number(params.slotZoom) || 100) / 100);
  // 取景偏移:50 = 内容块居中;往两头拖最多挪出半个内容块
  const fx = (Math.min(100, Math.max(0, Number(params.slotFx ?? 50) || 0)) - 50) / 100;
  const fy = (Math.min(100, Math.max(0, Number(params.slotFy ?? 50) || 0)) - 50) / 100;
  const cx = c.x + c.w / 2 + fx * c.w;
  const cy = c.y + c.h / 2 + fy * c.h;
  const outer: CSSProperties = { position: "absolute", left: x, top: y, width: bw, height: bh, borderRadius: r, overflow: "hidden", zIndex: 1, opacity: s.alpha };
  const inner: CSSProperties = {
    position: "absolute",
    left: bw / 2 - cx * k,
    top: bh / 2 - cy * k,
    width: W,
    height: H,
    transform: `scale(${k})`,
    transformOrigin: "0 0",
  };
  return (
    <div className="lys-host" style={outer} data-card-theme={slotTheme(shot!)}>
      <div className="lys-host-stage" ref={stageRef} style={inner}>
        {children}
      </div>
    </div>
  );
}
