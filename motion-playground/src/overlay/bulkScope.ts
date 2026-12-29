import type { OverlayCard } from "./types";

export type BulkScope = "selected" | "same-kind" | "segment" | "all";

export function bulkTargetIds(cards: OverlayCard[], source: OverlayCard, scope: BulkScope, selectedIds: string[] = []) {
  return new Set(cards.filter(card => {
    if (scope === "all") return true;
    if (scope === "same-kind") return card.kind === source.kind;
    if (scope === "selected") return selectedIds.includes(card.id);
    return source.seg ? card.seg === source.seg : card.start < source.end && card.end > source.start;
  }).map(card => card.id));
}
