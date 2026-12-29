/** Time needed to see the last intentional beat plus a short readable hold. */
export function recommendedCardDuration(kind: string, params: Record<string, unknown> = {}) {
  const base = ["screen-demo", "cam-pan", "focus-card", "pip-shrink", "layout-shot"].includes(kind) ? 15 : 5;
  if (kind === "variety-countdown") {
    const count = Math.min(99, Math.max(1, Number.parseInt(String(params.number ?? "3"), 10) || 3));
    const beat=Math.max(.15,Number(params.countdownBeatSec)||1);
    return Math.max(beat>=1?base:1.5, Math.ceil((count*beat + .7)*10)/10);
  }
  if (kind === "clip-parade") {
    const start = Number(params.paradeAt ?? 6);
    const step = Number(params.paradeStepMs ?? 140) / 1000;
    return Math.max(start>=5?base:1.5, Number.isFinite(start) && Number.isFinite(step) ? Math.ceil((start + Math.max(0, step) * 3 + 1) * 10) / 10 : base);
  }
  return base;
}
