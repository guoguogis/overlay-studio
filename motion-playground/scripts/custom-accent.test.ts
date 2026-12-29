import assert from 'node:assert/strict';
import test from 'node:test';
import { ACCENT_VAR, isAccentPalette } from '../src/effects/hud/accent';
import { EFFECTS } from '../src/effects/registry';
import { parseOverlay } from '../src/overlay/types';

test('semantic accent presets and custom hex colors resolve for preview and export', () => {
  assert.equal(ACCENT_VAR.blue, 'var(--hud-blue)');
  assert.equal(ACCENT_VAR['#34Ab56'], '#34Ab56');
  assert.equal(ACCENT_VAR['red'], undefined);
  assert.equal(ACCENT_VAR['#12345g'], undefined);
});

test('the color picker appears for semantic color choices, including the screenshot control', () => {
  const stroke = EFFECTS.find(effect => effect.id === 'stroke-title');
  const accent = stroke?.controls.find(control => control.label === '强调色(*词*)');
  assert.ok(accent?.type === 'select' && isAccentPalette(accent.options));
  const theme = stroke?.controls.find(control => control.key === 'theme');
  assert.ok(theme?.type === 'select' && !isAccentPalette(theme.options));
  const step = EFFECTS.find(effect => effect.id === 'step-timeline');
  const stepAccent = step?.controls.find(control => control.key === 'accent');
  assert.ok(stepAccent?.type === 'select' && isAccentPalette(stepAccent.options));
});

test('a chosen hex accent survives saving and loading an overlay document', () => {
  const { doc, error } = parseOverlay({ version: 1, ratio: 'h', cards: [
    { id: 'one', kind: 'step-timeline', start: 0, end: 2, params: { accent: '#34ab56' } },
  ] });
  assert.equal(error, undefined);
  assert.equal(doc?.cards[0].params.accent, '#34ab56');
});

