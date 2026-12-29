import { useLayoutEffect, useRef, type ReactNode } from "react";
import type { Control, EffectDef } from "./types";

/** Text fields used as annotations rather than the card's main headline. */
const SMALL_FIELD = /(?:kicker|eyebrow|foot|subtitle|sub|caption|label|desc|note|hint|source|tag|meta|^en$|^src$|small)/i;
const SMALL_LABEL = /小字|小注|注脚|脚注|来源|出处|副标题|说明|提示|备注|英文小|辅助文案/;
const MEDIA_FIELD = /(?:image|img\d*|video|audio|camera|camSrc|clip|url|path|font|color|icon)/i;
const KEY_PREFIX = "__smallTextSize_";
const EXTRA_FIELDS: Record<string, string[]> = {
  "glass-tag": ["items"],
  "quote-lockup": ["author"],
  "cover-stack": ["cap1", "cap2"],
  "cover-flow": ["cap1", "cap2", "cap3", "cap4", "cap5"],
  "map-territory": ["mapEn", "mapZh", "terrEn", "terrZh", "gapZh"],
  "burst-halo": ["meterEn", "meterZh"],
};

// 名字像小字、其实是数据/秒数的字段:不给字号滑杆(面板上有、拖了没反应)
const NOT_SMALL: Record<string, string[]> = {
  "sankey-flow": ["flows", "times"],
};

const KNOWN_SIZES: Record<string, Record<string, number>> = {
  "stat-proof": { kicker: 19, kickerZh: 20, footEn: 18, footZh: 20 },
  "section-head": { en: 19, src: 14, sub: 24 },
};
const KNOWN_SELECTORS: Record<string, Record<string, string>> = {
  "quote-lockup": {author: ".ql-author"},
  "stat-proof": {
    kicker: ".spf-kicker-en", kickerZh: ".spf-kicker-zh",
    footEn: ".spf-foot-en", footZh: ".spf-foot-zh",
  },
  "section-head": { en: ".shd-en", src: ".shd-src", sub: ".shd-sub" },
};

export function smallTextFields(effect: EffectDef<any>) {
  return effect.controls.filter((control) =>
    (control.type === "text" || control.type === "textarea") &&
    !MEDIA_FIELD.test(control.key) &&
    !NOT_SMALL[effect.id]?.includes(control.key) &&
    (SMALL_FIELD.test(control.key) || SMALL_LABEL.test(control.label) || EXTRA_FIELDS[effect.id]?.includes(control.key)),
  );
}

export function smallTextSizeKey(field: string) { return `${KEY_PREFIX}${field}`; }

export function smallTextSizeDefault(effectId: string, field: string, params?: Record<string, unknown>) {
  if (effectId === "section-head" && params?.size === "s")
    return ({ en: 15, src: 12, sub: 17 } as Record<string, number>)[field] ?? 20;
  const known = KNOWN_SIZES[effectId]?.[field];
  if (known) return known;
  if (/src|source/i.test(field)) return 16;
  if (/en|kicker|eyebrow/i.test(field)) return 19;
  if (/sub/i.test(field)) return 24;
  return 20;
}

export function smallTextControls(effect: EffectDef<any>): Control[] {
  return smallTextFields(effect).map((field) => ({
    key: smallTextSizeKey(field.key),
    label: `${field.label} · 字号`,
    type: "range" as const,
    min: 10,
    max: 72,
    step: 1,
    unit: "px",
  }));
}

function normalized(text: string) {
  return text.replace(/\*/g, "").replace(/\s+/g, " ").trim();
}

function targets(root: HTMLElement, value: string): HTMLElement[] {
  const pieces = value.split(/[|/\n]/).map(normalized).filter(Boolean);
  if (!pieces.length) return [];
  const nodes = [...root.querySelectorAll<HTMLElement>("*")];
  const matches = nodes.filter((node) => {
    if (!pieces.includes(normalized(node.textContent ?? ""))) return false;
    // Pick the innermost exact match so changing an annotation never resizes its container.
    return ![...node.children].some((child) => pieces.includes(normalized(child.textContent ?? "")));
  });
  // Repeated copy is ambiguous: never resize unrelated headline text.
  return pieces.flatMap(piece => {const exact=matches.filter(n=>normalized(n.textContent??"")===piece);return exact.length===1?exact:[];});
}

/** Keeps the preview and exported frames in sync, including late-mounted animated labels. */
export function SmallTextScope({ effect, params, children }: {
  effect: EffectDef<any>;
  params: Record<string, unknown>;
  children: ReactNode;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const active = smallTextFields(effect).flatMap((field) => {
    const size = Number(params[smallTextSizeKey(field.key)]);
    const value = String(params[field.key] ?? effect.defaults[field.key] ?? "");
    return Number.isFinite(size) && size >= 10 && value.trim()
      ? [{ field: field.key, size, value }]
      : [];
  });
  const signature = JSON.stringify(active);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || !active.length) return;
    const previous = new Map<HTMLElement, string>();
    const apply = () => {
      for (const { field, size, value } of active) {
        const selector = KNOWN_SELECTORS[effect.id]?.[field];
        const bound=[...root.querySelectorAll<HTMLElement>(`[data-small-text="${field}"]`)];
        const nodes = bound.length ? bound : selector ? [...root.querySelectorAll<HTMLElement>(selector)] : targets(root, value);
        for (const node of nodes) {
          if (!previous.has(node)) previous.set(node, node.style.fontSize);
          node.style.fontSize = `${size}px`;
        }
      }
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(root, { childList: true, characterData: true, subtree: true });
    return () => {
      observer.disconnect();
      previous.forEach((fontSize, node) => { node.style.fontSize = fontSize; });
    };
  // signature includes the displayed text and size; effect identity is fixed for this card.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, effect.id]);

  return <div ref={rootRef} style={{ display: "contents" }}>{children}</div>;
}
