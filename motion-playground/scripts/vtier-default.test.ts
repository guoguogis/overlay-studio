import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

// 9-8 起竖版让位档只看卡上自己设的,没设 = 不让(src/stage.ts effectiveTier)。
// 卡里再写 `vTier ?? "half"`,就会按「挂在顶部」算防出画,和画面上实际居中的位置对不上:
// 往上拖一点就被判成顶出画面、推回原处 —— 卡拖不上去。28 张卡踩过,这里把门关上。
test('cards treat an unset vTier as still, same as the editor', () => {
  const bad: string[] = [];
  const walk = (dir: string) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(p);
      else if (/\.tsx?$/.test(ent.name) && /vTier\s*(\?\?|\|\|)\s*["']half["']/.test(fs.readFileSync(p, 'utf8'))) bad.push(p);
    }
  };
  walk('src');
  assert.deepEqual(bad, [], '没设档位要按 still 算(或直接用 effectiveTier),别默认 half');
});
