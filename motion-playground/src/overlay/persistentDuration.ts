import type { OverlayCard } from "./types";

export const PERSISTENT_KINDS = new Set(["chapter-bar", "pin-board", "entity-chips"]);
export type DurationMode = "manual" | "chapter" | "project";

export function resolvePersistentEnds(cards: OverlayCard[], externalEnd: number): OverlayCard[] {
  const stableEnd = Math.max(externalEnd, ...cards.filter(c => !PERSISTENT_KINDS.has(c.kind)).map(c => c.end), 0);
  const projectEnd = stableEnd || Math.max(...cards.map(c => c.end), 0);
  const chapterStarts = cards.filter(c => c.kind === "chapter-bar").flatMap(c =>
    String(c.params.chapters ?? "").split("|").map(part => Number(part.trim().match(/([\d.]+)$/)?.[1]))
      .filter((n): n is number => Number.isFinite(n)));
  let changed = false;
  const result = cards.map(card => {
    const mode = card.params.durationMode as DurationMode | undefined;
    if (!PERSISTENT_KINDS.has(card.kind) || !mode || mode === "manual") return card;
    const nextChapter = Math.min(...chapterStarts.filter(start => start > card.start + 0.01));
    const target = mode === "chapter" && Number.isFinite(nextChapter) ? nextChapter : projectEnd;
    const end = Math.round(Math.max(card.start + 0.1, target) * 100) / 100;
    if (Math.abs(end - card.end) < 0.001) return card;
    changed = true;
    return { ...card, end };
  });
  return changed ? result : cards;
}
