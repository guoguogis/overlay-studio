import assert from 'node:assert/strict';
import fs from 'node:fs';
import puppeteer from 'puppeteer';

const base = process.argv[2] || 'http://127.0.0.1:5177';
const browser = await puppeteer.launch({
  headless: true,
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
});
const parse = raw => raw.trim() ? raw.trim().split(/\n+/).map(line => line.split(',').map(Number)) : [];

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', async dialog => { errors.push(dialog.message()); await dialog.dismiss(); });
  let hash = 5381;
  for (const char of (fs.existsSync('public/LICENSE.txt') ? fs.readFileSync('public/LICENSE.txt', 'utf8') : ''))
    hash = ((hash << 5) + hash + char.charCodeAt(0)) | 0;
  await page.evaluateOnNewDocument(accepted => {
    localStorage.setItem('overlayStudioEulaAccepted', accepted);
    localStorage.setItem('overlayStudioWelcomed', '1');
  }, String(hash >>> 0));

  const doc = {
    version: 1,
    cards: [{
      id: 'tour-route-test', kind: 'demo-tour', start: 0, end: 10,
      params: { videoSrc: '/demo/9月15日.mp4', stops: '', routeEdit: true, markZoom: 1.6, offsetX: 0, offsetY: 0 },
    }],
  };
  await page.goto(base, { waitUntil: 'networkidle2' });
  await page.evaluate(overlay => localStorage.setItem('overlayStudioAutosave', JSON.stringify({ overlay })), doc);
  await page.reload({ waitUntil: 'networkidle2' });
  await page.waitForSelector('.dtr-route-editor');

  const editor = await page.$('.dtr-route-editor');
  const box = await editor.boundingBox();
  assert(box);
  const at = (xp, yp) => ({ x: box.x + box.width * xp, y: box.y + box.height * yp });

  await page.mouse.click(at(0.25, 0.3).x, at(0.25, 0.3).y);
  await page.waitForSelector('.dtr-route-stop');
  let points = parse(await page.$eval('[data-control="stops"] textarea', el => el.value));
  assert.equal(points.length, 1);
  assert(Math.abs(points[0][0] + 25) < 0.2 && Math.abs(points[0][1] + 20) < 0.2);
  assert.equal(points[0][2], 1.6);

  await page.mouse.click(at(0.75, 0.7).x, at(0.75, 0.7).y);
  await page.waitForFunction(() => document.querySelectorAll('.dtr-route-stop').length === 2);
  assert(await page.$eval('.dtr-route-lines polyline', el => el.getAttribute('points').split(' ').length === 2));

  const first = await page.$('.dtr-route-stop');
  const firstBox = await first.boundingBox();
  await page.mouse.move(firstBox.x + firstBox.width / 2, firstBox.y + firstBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(firstBox.x + firstBox.width / 2 + 90, firstBox.y + firstBox.height / 2 + 55, { steps: 8 });
  await page.mouse.up();
  points = parse(await page.$eval('[data-control="stops"] textarea', el => el.value));
  assert(points[0][0] > -20 && points[0][1] > -15, 'drag did not update route coordinates');

  const moved = await page.$('.dtr-route-stop');
  const movedBox = await moved.boundingBox();
  await page.mouse.move(movedBox.x + movedBox.width / 2, movedBox.y + movedBox.height / 2);
  await page.mouse.wheel({ deltaY: -100 });
  await page.waitForFunction(() => document.querySelector('.dtr-route-stop small')?.textContent === '1.7×');
  points = parse(await page.$eval('[data-control="stops"] textarea', el => el.value));
  assert.equal(points[0][2], 1.7);

  const markers = await page.$$('.dtr-route-stop');
  const secondBox = await markers[1].boundingBox();
  await page.mouse.click(secondBox.x + secondBox.width / 2, secondBox.y + secondBox.height / 2, { count: 2, delay: 80 });
  await page.waitForFunction(() => document.querySelectorAll('.dtr-route-stop').length === 1);
  points = parse(await page.$eval('[data-control="stops"] textarea', el => el.value));
  assert.equal(points.length, 1);

  await page.waitForFunction(() => {
    const card = JSON.parse(localStorage.getItem('overlayStudioAutosave') || '{}').overlay?.cards?.[0];
    return card?.params?.stops?.split('\n').length === 1 && card.params.routeEdit === true;
  });
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('overlayStudioAutosave')).overlay);
  assert.equal(saved.cards[0].params.offsetX, 0, 'route editing moved the whole card');
  assert.equal(saved.cards[0].params.offsetY, 0, 'route editing moved the whole card');

  const exportQuery = new URLSearchParams({ export: '1', mode: 'timeline', doc: JSON.stringify(saved) });
  await page.goto(`${base}/?${exportQuery}`, { waitUntil: 'networkidle2' });
  assert.equal(await page.$('.dtr-route-editor'), null, 'route controls leaked into export');

  await page.goto(base, { waitUntil: 'networkidle2' });
  await page.evaluate(() => [...document.querySelectorAll('.tb-tab')].find(el => el.textContent === '效果库')?.click());
  await page.evaluate(() => [...document.querySelectorAll('.fx-item')]
    .find(el => el.querySelector('.fx-name')?.textContent.trim() === 'DemoTour')?.click());
  await page.click('[data-control="routeEdit"] button');
  await page.waitForSelector('.dtr-route-editor');
  const beforeLines = await page.$eval('[data-control="stops"] textarea', el => el.value.trim().split(/\n+/).length);
  const libBox = await page.$eval('.dtr-route-editor', el => {
    const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height };
  });
  await page.mouse.click(libBox.x + libBox.w * 0.1, libBox.y + libBox.h * 0.9);
  await page.waitForFunction(n => document.querySelector('[data-control="stops"] textarea').value.trim().split(/\n+/).length === n + 1, {}, beforeLines);

  assert.deepEqual(errors, []);
  console.log('PASS DemoTour visual route editor: add, drag, zoom, delete, save, export hide, library mode');
} finally {
  await browser.close();
}
