/** Optional fixed page slots. Existing offsets remain editable drag deltas. */
export function pageLayoutVars(p: Record<string, unknown>) {
  if (!Number.isFinite(p.pageX) || !Number.isFinite(p.pageY)) return {};
  return {
    "--page-x": `${Number(p.pageX) + (Number(p.offsetX) || 0)}px`,
    "--page-y": `${Number(p.pageY) + (Number(p.offsetY) || 0)}px`,
  };
}
export function hasPageLayout(p: Record<string, unknown>) {
  return Number.isFinite(p.pageX) && Number.isFinite(p.pageY);
}
