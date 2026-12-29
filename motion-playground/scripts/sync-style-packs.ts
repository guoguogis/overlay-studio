import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EFFECTS } from '../src/effects/registry';
import { SFX_SOUNDS, CAPTION_AUTO_SFX } from '../src/audio/library.mjs';
import { STYLE_PACKS } from '../src/effects/stylePacks';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const check = process.argv.includes('--check');
const generated = new Map<string, unknown>();
const packs = STYLE_PACKS.map(pack => {
  const defs = EFFECTS.filter(d => d.stylePack?.id === pack.id);
  const doc = { version: 1, theme: 'dark', style: pack.id, cards: defs.flatMap(def =>
    def.stylePack!.variants.map(v => ({ kind: def.id, variant: v.value })))
    .map((entry, i) => ({ id: `${entry.kind}-${entry.variant}`, kind: entry.kind, start: i*6, end: (i+1)*6,
      params: { ...defs.find(d => d.id === entry.kind)!.defaults, variant: entry.variant } })) };
  generated.set(`../docs/style-packs/${pack.id}-demo.json`, doc);
  if (pack.id === "animated-captions") generated.set("public/style-packs/animated-captions-demo.json", doc);
  return { ...pack, components: defs.map(({ Component: _Component, ...def }) => def) };
});
const mixedPlan = [
  { kind:'kinetic-keyword', params:{title:'让想法变成行动',keyword:'行动',subtitle:'从一个清晰的问题开始。',label:'A CREATIVE PROCESS'} },
  { kind:'glass-panel', params:{title:'搭建你的工作流程',subtitle:'为每一步留出明确的位置。',items:'整理目标|准备素材|执行计划|回看结果',label:'WORKFLOW'} },
  { kind:'kinetic-keyword', params:{title:'关键在于持续行动',keyword:'行动',subtitle:'先迈出一步，再不断修正。',variant:'block'} },
  { kind:'doodle-process', params:{title:'复杂问题，分步解决',labels:'拆解问题|小步尝试|获得反馈',variant:'loop'} },
  { kind:'kinetic-hero', params:{title:'让每一次尝试，\n都成为下一步的依据。',subtitle:'方法总结'} },
  { kind:'glass-card', params:{title:'把注意力放回过程',subtitle:'清晰、反馈、持续改进。',number:'01',items:'一次做好一件事',label:'NEXT STEP'} },
];
generated.set('../docs/style-packs/mixed-style-demo.json', {version:1,theme:'dark',style:'liquid-glass',cards:mixedPlan.map((entry,i)=>({
  id:`mixed-${i+1}`,kind:entry.kind,start:i*6,end:(i+1)*6,
  params:{...EFFECTS.find(d=>d.id===entry.kind)!.defaults,...entry.params},
}))});
generated.set('public/style-packs/catalog.json', {
  schemaVersion: 1,
  soundLibrary: { sounds: SFX_SOUNDS, captionAuto: CAPTION_AUTO_SFX, instructions: '字幕卡使用captionSound/captionVolume，其余卡使用sfx/sfxVolume；按语义选择15种音效，也可auto按类型搭配。custom-file 可使用上传的音频文件；sfxOffset、sfxFadeIn、sfxFadeOut 控制偏移与淡入淡出，sfxSync=steps 可按逐项时间触发。默认音量0.45；none明确静音。编辑台与导出使用相同事件；单次最多3.2秒且不超过卡时长。' },
  usage: '先选择风格包，再按 semanticHints/description 匹配口播语义。kind 使用 components.id，params 在 defaults 基础上修改，时间引用 SRT。全局 style 可选；组件自身保持风格。',
  animatedCaptions: {
    style: 'animated-captions', prompt: '/style-packs/animated-captions-prompt.md',
    instructions: '每条 SRT 一张卡，保留全部原文和精确 start/end。按语义选择 23 种 caption-*，title 为原文、keyword 为其中的重点词。默认44px、captionY78、scale1，不加重复 caption-track，不套用内容卡的段落密度规则。',
    timing: 'karaoke 可用 karaokeSegments 和 karaokeTimes 手动指定逐词起始时间；留空时按句时长均匀推进。SRT 本身不含逐字配音时间。',
  },
  glassExport: '透明 MOV 仅保留玻璃底色、边缘和高光；背景模糊只作用于渲染时同场的背景，无法在剪辑软件里实时模糊后叠加的视频。',
  mixedStyleRecipe: {
    brief: '整条视频使用 Liquid Glass，重点词用 Kinetic，复杂概念少量使用 Doodle。',
    primary: ['liquid-glass'], emphasis: ['kinetic'], explanation: ['doodle'],
    instructions: '同一份 cards 可混用任意风格的 kind；组件保持自己的视觉。style 仅是全局 HUD 基础材质。每个语义段优先一个主组件；不要把所有风格全部叠在一个画面。',
  },
  parameterNotes: { common: ['position','scale','rotation','opacity','duration','easing','color','accentColor','fontSize','entrance','exit'],
    scale: 'scale 在编辑台共用滑块中调整，范围 0.4–3；默认 1。位置仍由 position/offsetX/offsetY 控制。',
    material: 'borderRadius 用于综艺、赛博等卡片底板；Liquid Glass 保留 radius；blur 只给玻璃组件。img1/img2 可上传本地素材。',
    data: 'cyber-data 的 items 格式为 名称:百分比，以 | 分隔，最多 4 项。progress 范围 0–100。',
  },
  packs,
});
let failed = false;
for (const [relative, value] of generated) {
  const file = path.resolve(root, relative);
  const text = JSON.stringify(value, null, 2) + '\n';
  if (check) {
    if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== text) { console.error(`Needs sync: ${relative}`); failed = true; }
  } else { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); }
}
if (failed) process.exit(1);
console.log(`${check ? 'Checked' : 'Generated'} ${packs.length} style packs, ${packs.reduce((n,p)=>n+p.components.length,0)} components, ${packs.reduce((n,p)=>n+p.components.reduce((s,c)=>s+c.stylePack!.variants.length,0),0)} variants.`);
