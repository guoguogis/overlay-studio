/* 更新(git pull)会覆盖这个文件,不要直接改;要改请复制一份。
   想调整动效卡,请改卡片组件本身,不要改这里。 */
import type { EffectDef } from "./types";
import { quoteLockupDef } from "./QuoteLockup";
import { stepTimelineDef } from "./hud/StepTimeline";
import { rankBarsDef } from "./hud/RankBars";
import { punchPillDef } from "./hud/PunchPill";
import { termCardDef } from "./hud/TermCard";
import { checklistDef } from "./hud/Checklist";
import { terminal3DDef } from "./hud/Terminal3D";
import { ringMetricDef } from "./hud/RingMetric";
import { versusCardDef } from "./hud/VersusCard";
import { uiCalloutDef } from "./hud/UICallout";
import { typeShiftDef } from "./hud/TypeShift";
import { blurTextDef } from "./hud/BlurText";
import { odometerDef } from "./hud/Odometer";
import { focusCardDef } from "./hud/FocusCard";
import { chapterBarDef } from "./hud/ChapterBar";
import { captionTrackDef } from "./hud/CaptionTrack";
import { statProofDef } from "./hud/StatProof";
import { growthCurveDef } from "./hud/GrowthCurve";
import { entityChipsDef } from "./hud/EntityChips";
import { pinBoardDef } from "./hud/PinBoard";
import { growthBarsDef } from "./hud/narrative/GrowthBars";
import { donutSplitDef } from "./hud/narrative/DonutSplit";
import { waterfallBridgeDef } from "./hud/narrative/WaterfallBridge";
import { radarProfileDef } from "./hud/narrative/RadarProfile";
import { waffleFillDef } from "./hud/narrative/WaffleFill";
import { checkMatrixDef } from "./hud/narrative/CheckMatrix";
import { agentTimelineDef } from "./hud/narrative/AgentTimeline";
import { calloutStreamDef } from "./hud/narrative/CalloutStream";
import { quadrantMapDef } from "./hud/narrative/QuadrantMap";
import { statDuoDef } from "./hud/narrative/StatDuo";
import { timelineRailDef } from "./hud/narrative/TimelineRail";
import { causalChainDef } from "./hud/narrative/CausalChain";
import { vennSetDef } from "./hud/narrative/VennSet";
import { logicTreeDef } from "./hud/narrative/LogicTree";
import { pyramidStackDef } from "./hud/narrative/PyramidStack";
import { mindMapDef } from "./hud/narrative/MindMap";
import { concentricRingsDef } from "./hud/narrative/ConcentricRings";
import { heatGridDef } from "./hud/narrative/HeatGrid";
import { barLineComboDef } from "./hud/narrative/BarLineCombo";
import { bubbleCloudDef } from "./hud/narrative/BubbleCloud";
import { treemapTilesDef } from "./hud/narrative/TreemapTiles";
import { funnelStepsDef } from "./hud/narrative/FunnelSteps";
import { cycleLoopDef } from "./hud/narrative/CycleLoop";
import { fishboneDef } from "./hud/narrative/Fishbone";
import { ganttTrackDef } from "./hud/narrative/GanttTrack";
import { journeyMapDef } from "./hud/narrative/JourneyMap";
import { swimLanesDef } from "./hud/narrative/SwimLanes";
import { popInDef } from "./hud/moves/PopIn";
import { burstDef } from "./hud/moves/Burst";
import { lineDrawDef } from "./hud/moves/LineDraw";
import { maskRevealDef } from "./hud/moves/MaskReveal";
import { squashStretchDef } from "./hud/moves/SquashStretch";
import { impactShakeDef } from "./hud/moves/ImpactShake";
import { bounceDef } from "./hud/moves/Bounce";
import { pulseDef } from "./hud/moves/Pulse";
import { typewriterDef } from "./hud/moves/Typewriter";
import { kineticTypeDef } from "./hud/moves/KineticType";
import { waveTextDef } from "./hud/moves/WaveText";
import { textOnPathDef } from "./hud/moves/TextOnPath";
import { variableFontDef } from "./hud/moves/VariableFont";
import { textMaskDef } from "./hud/moves/TextMask";
import { textScrambleDef } from "./hud/moves/TextScramble";
import { glitchTextDef } from "./hud/moves/GlitchText";
import { lightSweepDef } from "./hud/moves/LightSweep";
import { shapeMorphDef } from "./hud/moves/ShapeMorph";
import { liquidMotionDef } from "./hud/moves/LiquidMotion";
import { particlesDef } from "./hud/moves/Particles";
import { parallaxDef } from "./hud/moves/Parallax";
import { wiggleDef } from "./hud/moves/Wiggle";
import { repeaterDef } from "./hud/moves/Repeater";
import { kaleidoscopeDef } from "./hud/moves/Kaleidoscope";
import { lineBoilDef } from "./hud/moves/LineBoil";
import { pixelateDef } from "./hud/moves/Pixelate";
import { motionTrailDef } from "./hud/moves/MotionTrail";
import { flipCardDef } from "./hud/moves/FlipCard";
import { motionPathDef } from "./hud/moves/MotionPath";
import { pingPongDef } from "./hud/moves/PingPong";
import { stopMotionDef } from "./hud/moves/StopMotion";
import { shatterDef } from "./hud/moves/Shatter";
import { explodedViewDef } from "./hud/moves/ExplodedView";
import { splitScreenDef } from "./hud/moves/SplitScreen";
import { withBreath } from "./breath";

/** 按用途分组:同组内是"同一类需求的可选项",挑一张用即可 */
export interface EffectGroup {
  title: string;
  effects: EffectDef<any>[];
}

export const EFFECT_GROUPS: EffectGroup[] = [
  {
    /* 全程在场的层:一张卡从 0 拉到视频结尾,让画面没有一帧"没人管" */
    title: "常驻层",
    effects: [chapterBarDef, pinBoardDef, captionTrackDef],
  },
  {
    /* 证据实证:观点用真素材/真数字背书,语义可视化的核心 */
    title: "证据实证",
    effects: [statProofDef],
  },
  {
    title: "数据指标",
    effects: [
      ringMetricDef,
      odometerDef,
      rankBarsDef,
      growthCurveDef,
      growthBarsDef,
      donutSplitDef,
      waterfallBridgeDef,
      radarProfileDef,
      waffleFillDef,
      statDuoDef,
      heatGridDef,
      barLineComboDef,
      bubbleCloudDef,
      treemapTilesDef,
      funnelStepsDef,
    ],
  },
  {
    /* 把一件事拆开看:层级、并列、归因、圈层 —— 不靠坐标轴,靠形状讲关系 */
    title: "结构拆解",
    effects: [logicTreeDef, pyramidStackDef, mindMapDef, fishboneDef, concentricRingsDef, vennSetDef],
  },
  {
    title: "对比取舍",
    effects: [versusCardDef, checkMatrixDef, quadrantMapDef],
  },
  {
    title: "金句观点",
    effects: [quoteLockupDef, punchPillDef],
  },
  {
    title: "步骤流程",
    effects: [
      stepTimelineDef,
      checklistDef,
      agentTimelineDef,
      timelineRailDef,
      causalChainDef,
      cycleLoopDef,
      ganttTrackDef,
      journeyMapDef,
      swimLanesDef,
    ],
  },
  {
    title: "教程标注",
    effects: [termCardDef, uiCalloutDef, calloutStreamDef],
  },
  {
    title: "文字进场",
    effects: [blurTextDef, typeShiftDef],
  },
  {
    /* 动效技法:主角是那个动作本身,文字是挂在动作上的台词 */
    title: "技法 · 入场",
    effects: [popInDef, burstDef, lineDrawDef, maskRevealDef, squashStretchDef, impactShakeDef, bounceDef, pulseDef],
  },
  {
    title: "技法 · 文字",
    effects: [typewriterDef, kineticTypeDef, waveTextDef, textOnPathDef, variableFontDef, textMaskDef, textScrambleDef, glitchTextDef, lightSweepDef],
  },
  {
    title: "技法 · 材质与循环",
    effects: [shapeMorphDef, liquidMotionDef, particlesDef, parallaxDef, wiggleDef, repeaterDef, kaleidoscopeDef, lineBoilDef, pixelateDef],
  },
  {
    title: "技法 · 运动与结构",
    effects: [motionTrailDef, flipCardDef, motionPathDef, pingPongDef, stopMotionDef, shatterDef, explodedViewDef, splitScreenDef],
  },
  {
    /* 人物锚定:效果直接"碰"人物 */
    title: "人物锚定",
    effects: [entityChipsDef],
  },
  {
    title: "场景 · 运镜",
    effects: [focusCardDef],
  },
  {
    title: "场景 · B-roll",
    effects: [terminal3DDef],
  },
];

// 每张卡外面套一层呼吸层(顶栏「呼吸感」打开才生效,见 breath.tsx)
for (const g of EFFECT_GROUPS) g.effects = g.effects.map(withBreath);

// 平铺列表(消费端按 id 取用;id 即 overlay JSON 的 kind)
export const EFFECTS: EffectDef<any>[] = EFFECT_GROUPS.flatMap((g) => g.effects);
