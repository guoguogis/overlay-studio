import type { Control, PresetRole } from "../effects/types";

// Presets copy appearance and layout only. New or unclassified fields stay on
// the destination card; being a slider or a select does not make data a style.
const STYLE_KEYS = new Set(`
  aAccent accent accentA accentB accentColor aColor alpha background bColor bg
  bgAlpha bgFeather bgInsetX blur bob borderRadius bottomSafe bullet
  camDX camDY camH camOffsetX camOffsetY camW captionColor captionEmphasis
  captionSize captionY cardH cardW chip1Bg chipDeco chipShape color colors cols
  corner decoration density depth dim dimPast easing enter entrance exit
  feather fill fit float focus font fontSize frameRatio gap glass glassAlpha
  glow grad grow highlight hotAccent hubX layer layout leftX leftY listSide
  mark markZoom meterX meterY motion offsetX offsetY opacity orient paper
  panX panY progAccent progAlpha progMode radius resAccent rightX rightY
  ring ringH ringW ringX ringY rotation rowFx safeBottom safeTop shape
  showEn showMeter showProgress showRing showTitle side sideTilt size
  strength strokeColor strokeOn strokeW style surface texture theme tileTilt
  tilt tone top topAccent topSafe variant w w1 w2 w3 width winAspect
  winRatio winSize winW winX winY x1 x2 x3 y1 y2 y3 zoom amount
`.trim().split(/\s+/));

const MEDIA_KEYS = new Set(`
  camSrc clips imgSrc leftIcon leftImg rightIcon rightImg src tiles zoneIcon
`.trim().split(/\s+/));

const TIMING_KEYS = new Set(`
  captionSound captionVolume captionSpeed cps duration orbitSec periodSec
  speed vidRate fadeOut moveSec tourSec stagger loop sfx sfxVolume
  times stopsAt dockTimes segSecs zooms
`.trim().split(/\s+/));

// These controls exist at the panel level rather than in an effect definition.
const UNIVERSAL_STYLES: Control[] = [
  { key: "scale", label: "卡片大小", type: "range", min: .4, max: 3, step: .05 },
  { key: "offsetX", label: "水平位置", type: "range", min: -1920, max: 1920, step: 1 },
  { key: "offsetY", label: "垂直位置", type: "range", min: -1920, max: 1920, step: 1 },
  { key: "vTier", label: "竖版让位", type: "select", options: ["", "half", "full"].map(value => ({ label: value, value })) },
  { key: "shadow", label: "投影", type: "select", options: ["none", "soft", "hard", "outline"].map(value => ({ label: value, value })) },
].map(c => ({ ...c, presetRole: "style" } as Control));

export function presetRole(control: Control): PresetRole {
  const { key } = control;
  if (key.startsWith("__smallTextSize_") && control.type === "range") return "style";
  if (key.startsWith("__")) return "content";
  if (control.presetRole) return control.presetRole;
  if (/^(img|videoSrc)\d*$/.test(key) || MEDIA_KEYS.has(key)) return "media";
  if (/^clip(?:Start)?\d*$/.test(key) || /(?:At|Ms)$/.test(key) || TIMING_KEYS.has(key)) return "timing";
  if (control.type === "text" || control.type === "textarea") {
    return key === "font" || key === "colors" ? "style" : "content";
  }
  if (control.type === "color" || STYLE_KEYS.has(key)) return "style";
  // Particle quantity is visual, unlike dots/cells/grid sizes used as data.
  if (key === "count" && control.type === "range") return "style";
  return "content";
}

function styleControls(controls: Control[]): Control[] {
  const ownKeys = new Set(controls.map(c => c.key));
  return [...controls, ...UNIVERSAL_STYLES.filter(c => !ownKeys.has(c.key))]
    .filter(c => presetRole(c) === "style");
}

function validValue(control: Control, value: unknown): boolean {
  switch (control.type) {
    case "range": return typeof value === "number" && Number.isFinite(value) && value >= control.min && value <= control.max;
    case "toggle": return typeof value === "boolean";
    case "select": return control.options.some(option => option.value === value);
    case "color": return typeof value === "string" && /^#[\da-f]{6}$/i.test(value);
    default: return typeof value === "string";
  }
}

/** Also filter on application so presets saved by older versions remain safe. */
export function pickStylePreset(controls: Control[], values: Record<string, unknown>): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  for (const control of styleControls(controls)) {
    const value = values[control.key];
    if (Object.hasOwn(values, control.key) && validValue(control, value)) patch[control.key] = value;
  }
  return patch;
}

/** Reset only appearance, including removal of optional style overrides. */
export function defaultStylePatch(
  controls: Control[], defaults: Record<string, unknown>, current: Record<string, unknown>,
): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  for (const { key } of styleControls(controls)) {
    if (Object.hasOwn(defaults, key) || Object.hasOwn(current, key)) {
      patch[key] = Object.hasOwn(defaults, key) ? defaults[key] : undefined;
    }
  }
  return patch;
}
