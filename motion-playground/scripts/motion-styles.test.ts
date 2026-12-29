import assert from "node:assert/strict";
import { test } from "node:test";
import { MOTION_STYLES } from "../src/effects/styles/catalog";
import targets from "../src/effects/styles/targets.json";
import { EFFECTS } from "../src/effects/registry";
import { parseOverlay } from "../src/overlay/types";

test("11 styles survive project round-trip without changing card content or timing", () => {
  const raw = { version: 1, theme: "dark", cards: [{ id: "proof", kind: "rank-bars", start: 2.5, end: 9, params: { ...EFFECTS.find((e) => e.id === "rank-bars")!.defaults, rows: "甲,17|乙,9", offsetX: 30, offsetY: -40 } }] };
  const baseline = parseOverlay(JSON.stringify(raw)).doc!;
  assert.equal(MOTION_STYLES.length, 11);
  for (const s of MOTION_STYLES) {
    const result = parseOverlay(JSON.stringify({ ...raw, style: s.value }));
    assert.equal(result.error, undefined);
    assert.equal(result.doc?.style, s.value);
    assert.deepEqual(result.doc?.cards, baseline.cards);
  }
});
test("every core effect has an explicit target; deleted cards cannot leave stale targets", () => {
  assert.deepEqual(Object.keys(targets).sort(), EFFECTS.map((e) => e.id).sort());
});
test("legacy and unsupported styles preserve old parse behavior", () => {
  const doc = { version: 1, cards: [] };
  assert.equal(parseOverlay(JSON.stringify(doc)).doc?.style, undefined);
  assert.equal(parseOverlay(JSON.stringify({ ...doc, style: "sketch" })).doc?.style, "sketch");
  assert.equal(parseOverlay(JSON.stringify({ ...doc, style: "not-a-style" })).doc?.style, undefined);
});

test("paper coverage never silently falls back for a newly registered effect", async () => {
  const {default: coverage} = await import("../src/effects/styles/paperCoverage.json");
  for (const effect of EFFECTS) {
    const entry = coverage[effect.id as keyof typeof coverage];
    assert.ok(entry, `Paper needs an explicit decision for ${effect.id}`);
    assert.ok(["connected", "paint", "source", "native"].includes(entry.status));
    if(entry.status === "connected") assert.ok(entry.roles.length, `${effect.id} has no content role`);
  }
});
