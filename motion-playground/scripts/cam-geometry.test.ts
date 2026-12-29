import test from 'node:test';
import assert from 'node:assert/strict';
import { demoTourCamGeomAt, demoTourOut, withCamChain } from '../src/effects/hud/camGeom';
import type { EmphMode } from '../src/effects/styles/emph';

type Card = { id: string; kind: string; start: number; end: number; params: Record<string, unknown> };
const pair = (a: unknown, b: unknown): Card[] => [
  { id: 'focus', kind: 'focus-card', start: 0, end: 5, params: { chainNext: true, emph: a } },
  { id: 'pip', kind: 'pip-shrink', start: 5, end: 10, params: { emph: b } },
];
const chain = (cards: Card[], mode?: EmphMode) => withCamChain(cards, 'h', mode);
const geometry = (t: number, dur: number, speed: number) => demoTourCamGeomAt({}, 'h', t, dur, speed);

test('camera relay requires both cards to resolve to refined styles, respecting card overrides', () => {
  for (const global of [undefined, 'plate', 'bare', 'outline'] as const) {
    for (const a of [undefined, 'auto', 'off', 'outline', 'plate', 'bare']) {
      for (const b of [undefined, 'auto', 'off', 'outline', 'plate', 'bare']) {
        const refined = (mode: unknown) => ['plate', 'bare'].includes(String(mode === undefined || mode === 'auto' ? global : mode));
        const cards = pair(a, b);
        const result = chain(cards, global);
        assert.equal(result[0].params.__chainOut === true, refined(a) && refined(b), `${global}/${a}/${b}`);
        assert.equal(Boolean(result[1].params.__fromBox), refined(a) && refined(b));
        assert.equal(cards[0].params.__chainOut, undefined, 'saved card is unchanged');
      }
    }
  }
});

test('relay preserves disabled and separated cards', () => {
  const disabled = pair('plate', 'plate'); disabled[0].params.chainNext = false;
  assert.equal(chain(disabled), disabled);
  const separated = pair('plate', 'plate'); separated[1].start = 5.2;
  assert.equal(chain(separated), separated);
});

test('demo camera speed accelerates entry and keeps return anchored to the original end', () => {
  const duration = 10, { out0, end } = demoTourOut(duration);
  for (const speed of [0.5, 1, 2, 4]) {
    assert.deepEqual(geometry(0.5 / speed, duration, speed), geometry(0.5, duration, 1));
    const exitAt = end - (end - out0) / speed;
    const halfway = geometry((exitAt + end) / 2, duration, speed);
    assert.ok(Math.abs(halfway.s - 0.5) < 1e-10);
    assert.equal(geometry(end, duration, speed).s, 0, 'return finishes before card fade');
    assert.deepEqual(geometry(0.5 / speed, Infinity, speed), geometry(0.5, Infinity, 1));
    assert.ok(Object.values(geometry(Infinity, Infinity, speed)).every(Number.isFinite));
  }
  assert.notEqual(geometry(0.5, duration, 2).w, geometry(0.5, duration, 1).w);
});
