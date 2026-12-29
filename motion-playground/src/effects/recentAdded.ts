import type { EffectDef } from "./types";

/** 侧栏「最近新增」显示加入多少天以内的卡 */
export const RECENT_ADDED_DAYS = 30;

/** 这张卡是不是最近 RECENT_ADDED_DAYS 天加进卡库的(看 def.addedAt,没写的老卡不算) */
export function isRecentlyAdded(e: EffectDef<any>, now = Date.now()): boolean {
  if (!e.addedAt) return false;
  const t = Date.parse(`${e.addedAt}T00:00:00`);
  return Number.isFinite(t) && now - t <= RECENT_ADDED_DAYS * 86400000;
}
