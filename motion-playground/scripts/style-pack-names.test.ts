import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { EFFECT_GROUPS } from '../src/effects/registry';

// SKILL.md 里手写的「风格名 `前缀-`」要和卡库分组对得上。
// 2026-11-20 那里把节目组 zy- 写成「综艺」,用户点名综艺风时 agent 混用了 zy- 和 variety- 两套。
test('style names written in SKILL.md match the card groups', () => {
  const md = fs.readFileSync('../.claude/skills/overlay-fx-generator/SKILL.md', 'utf8');
  const line = md.split('\n').find((l) => l.startsWith('这期定了风格('));
  if (!EFFECT_GROUPS.some(g => g.set)) {
    assert.equal(line, undefined);
    return;
  }
  assert.ok(line, 'SKILL.md 里找不到「这期定了风格(」那一行');
  const bad: string[] = [];
  for (const [, name, prefix] of line.matchAll(/([一-龥]+) `([a-z]+)-`/g)) {
    const g = EFFECT_GROUPS.find((x) => x.effects.some((e) => e.id.startsWith(prefix + '-')));
    if (!g) continue; // 发行版裁掉的风格不查
    if (!g.title.startsWith(name)) bad.push(`写的是「${name} ${prefix}-」,卡库里 ${prefix}- 叫「${g.title}」`);
  }
  assert.deepEqual(bad, []);
});
