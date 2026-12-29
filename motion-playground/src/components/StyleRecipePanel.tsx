import { useRef, useState } from "react";
import { parseRecipe, type RecipeTokens, type StyleRecipe } from "../effects/styleRecipe";
import type { EffectDef } from "../effects/types";

const storeKey = (style: string) => `style-recipes-v1:${style}`;

function loadMine(style: string): StyleRecipe[] {
  try {
    const v = JSON.parse(localStorage.getItem(storeKey(style)) ?? "[]");
    return Array.isArray(v) ? v.map((r) => parseRecipe(r, style)).filter((r): r is StyleRecipe => !!r) : [];
  } catch {
    return [];
  }
}

function download(r: StyleRecipe) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(r, null, 2)], { type: "application/json" }));
  a.download = `${r.style}-${r.label}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

/** 色块:配方 tokens 里的颜色值取前四个 */
const swatch = (t: RecipeTokens) => Object.values(t).filter((v): v is string => typeof v === "string" && /^#[0-9a-f]{3,8}$/i.test(v)).slice(0, 4);

/** 控件名对到 token 名:同名,或 k 前缀(kInk → ink) */
const tokenOf = (key: string) => (/^k[A-Z]/.test(key) ? key[1].toLowerCase() + key.slice(2) : key);

/**
 * 一键换整套样子,四套风格共用:配方从卡所属的 StyleSet 来,只动样式不动内容。
 * 整片 = 写进 doc.styleKits,以后加的卡也跟着;这张 = 只改当前卡,压过整片。
 * 风格接入的约定:单张改样式的控件标 presetRole:"style",名字和 token 同名或写成 k 前缀,空值 / 0 = 跟随。
 */
export function StyleRecipePanel({ set, effect, params, onChangeMany, styleKits, onStyleKit }: {
  set: { id: string; recipes: StyleRecipe[] };
  effect: EffectDef<any>;
  params: Record<string, unknown>;
  onChangeMany?: (patch: Record<string, unknown>) => void;
  styleKits?: Record<string, StyleRecipe>;
  onStyleKit?: (style: string, recipe: StyleRecipe | undefined) => void;
}) {
  const style = set.id;
  const [mine, setMine] = useState<StyleRecipe[]>(() => loadMine(style));
  const [scope, setScope] = useState<"doc" | "card">(onStyleKit ? "doc" : "card");
  const [msg, setMsg] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const whole = styleKits?.[style];
  const styleCtrls = effect.controls.filter((c) => c.presetRole === "style");
  const persist = (next: StyleRecipe[]) => {
    setMine(next);
    try {
      localStorage.setItem(storeKey(style), JSON.stringify(next));
    } catch {
      setMsg("这台机器存不下,用导出存成文件");
    }
  };
  const apply = (r: StyleRecipe, builtin: boolean) => {
    if (scope === "doc" && onStyleKit) {
      onStyleKit(style, r);
      setMsg("整片这套风格的卡已换(单独改过的卡不变)");
      return;
    }
    // 这张卡先前单独改的样式清掉,才看得出配方的样子。随机码留着
    const patch: Record<string, unknown> = {};
    for (const c of styleCtrls) {
      const d = (effect.defaults as Record<string, unknown>)[c.key];
      if (c.key !== "seed" && (d === "" || d === 0)) patch[c.key] = d;
    }
    onChangeMany?.({ ...patch, recipe: builtin ? r.id : "", recipeData: builtin ? undefined : r });
    setMsg("这张卡已换");
  };
  /** 这张卡现在的样子:整片 + 这张的配方 + 这张改的值 */
  const currentTokens = (): RecipeTokens => {
    const own = parseRecipe(params.recipeData, style) ?? set.recipes.find((r) => r.id === params.recipe);
    const known = new Set(set.recipes.flatMap((r) => Object.keys(r.tokens)));
    const out: RecipeTokens = { ...whole?.tokens, ...own?.tokens };
    for (const c of styleCtrls) {
      const v = params[c.key];
      if (c.key === "recipe" || c.key === "seed" || v === "" || v === 0 || v === undefined) continue;
      const t = tokenOf(c.key);
      if (known.has(t) && (typeof v === "string" || typeof v === "number" || typeof v === "boolean")) out[t] = v;
    }
    return out;
  };
  const save = () => {
    const label = window.prompt("给这套配方起个名字:")?.trim();
    if (!label) return;
    const r: StyleRecipe = { version: 1, style, id: `my-${label}`, label, tokens: currentTokens() };
    persist([...mine.filter((m) => m.id !== r.id), r]);
    setMsg(`已存「${label}」`);
  };
  const importFile = async (f: File) => {
    try {
      const raw = JSON.parse(await f.text());
      const ok = (Array.isArray(raw) ? raw : [raw]).map((x) => parseRecipe(x, style)).filter((r): r is StyleRecipe => !!r);
      if (!ok.length) return setMsg("这个文件里没有这套风格的配方");
      persist([...mine.filter((m) => !ok.some((r) => r.id === m.id)), ...ok]);
      setMsg(`导入了 ${ok.length} 套`);
    } catch {
      setMsg("这个文件读不出来");
    }
  };
  const chip = (r: StyleRecipe, builtin: boolean) => (
    <div key={r.id} style={{ display: "flex", gap: 4 }}>
      <button type="button" className="video-btn" title={r.note ?? r.label} aria-pressed={whole?.id === r.id} style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 6, justifyContent: "flex-start" }} onClick={() => apply(r, builtin)}>
        <span style={{ display: "flex", flex: "none" }}>
          {swatch(r.tokens).map((c, i) => <i key={i} style={{ width: 8, height: 18, background: c, display: "block" }} />)}
        </span>
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.label}</span>
      </button>
      {!builtin && <button type="button" className="video-btn" title={`导出「${r.label}」发给别人`} onClick={() => download(r)}>导出</button>}
      {!builtin && <button type="button" className="video-btn" title={`删掉「${r.label}」`} onClick={() => window.confirm(`删掉配方「${r.label}」?`) && persist(mine.filter((m) => m.id !== r.id))}>删</button>}
    </div>
  );
  return (
    <div className="ctrl">
      <p className="ctrl-hint">换一整套样子,不动文案和素材。</p>
      {onStyleKit && (
        <div className="preset-line">
          <select className="ctrl-input kind-select" aria-label="配方用在哪" value={scope} onChange={(e) => setScope(e.target.value as "doc" | "card")}>
            <option value="doc">用在整片</option>
            <option value="card">只用在这张</option>
          </select>
          {whole && <button type="button" className="preset-reset-btn" onClick={() => { onStyleKit(style, undefined); setMsg("整片配方已清掉"); }}>清掉整片配方</button>}
        </div>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>{set.recipes.map((r) => chip(r, true))}</div>
      {mine.length > 0 && <div style={{ display: "grid", gap: 6, marginTop: 6 }}>{mine.map((r) => chip(r, false))}</div>}
      <div className="preset-line">
        <button type="button" className="video-btn" onClick={save} title="把这张卡现在的样子存成配方">存为我的配方</button>
        <button type="button" className="video-btn" onClick={() => fileRef.current?.click()}>导入</button>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void importFile(f); e.target.value = ""; }} />
      </div>
      {msg && <p className="ctrl-hint">{msg}</p>}
    </div>
  );
}
