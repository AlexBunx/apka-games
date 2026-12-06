// Критик графики: снимки ассетов в самой игре (настоящий размер): подборы, HUD, кнопка огня, пули и вспышки.
// Запуск: node critic/art_ingame.js  → critic/out/art-ingame-*.png (их подхватывает critic/art_check.py)
const { chromium } = require('playwright');
const path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = path.join(__dirname, 'out');
(async () => {
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 1 });
  await pg.goto('file://' + path.join(ROOT, 'vverh-po-chatu', 'index.html'));
  await pg.waitForTimeout(500);
  await pg.waitForTimeout(500); if (await pg.isVisible('#gift')) { await pg.click('#giftOpen'); await pg.waitForTimeout(200); await pg.click('#giftOpen'); }
  await pg.click('#play'); await pg.waitForTimeout(300); await pg.click('#lvlList .lvl'); await pg.waitForTimeout(600);
  // 1) все подборы в ряд, на тёмном фоне и на фоне белого пузыря
  const types = await pg.evaluate(() => {
    S.enemies = []; S.bossShots = [];
    const t = ['shotgun', 'smg', 'laser', 'rocket', 'banhammer', 'mute', 'shield', 'magnet', 'jump', 'wipe', 'life'];
    S.paused = true;
    const y0 = S.camY + 300;
    S.bubbles.push({ kind: 'text', side: 'in', text: '', x: 0, y: y0 + 50, w: VW, h: 60, hp: 99, maxHp: 99, flash: 0, time: '' });
    t.forEach((k, i) => S.pickups.push({ type: k, x: 8 + (i % 6) * 62, y: y0 + (i < 6 ? 0 : 62), w: 34, h: 34, vy: 0, life: 99 }));
    return t;
  });
  await pg.waitForTimeout(200);
  const camY = await pg.evaluate(() => S.camY);
  await pg.screenshot({ path: path.join(OUT, 'art-ingame-1-pickups.png'), clip: { x: 0, y: 290, width: 390, height: 110 } });
  // 2) HUD с оружием и бонусами, кнопка огня
  await pg.evaluate(() => { S.pickups = []; setWeapon('banhammer'); S.wTime = 9; takeBonus('shield'); takeBonus('magnet'); takeBonus('jump'); S.lives = 4; });
  await pg.waitForTimeout(150);
  await pg.screenshot({ path: path.join(OUT, 'art-ingame-2-hud.png'), clip: { x: 0, y: 0, width: 390, height: 120 } });
  await pg.screenshot({ path: path.join(OUT, 'art-ingame-3-fire.png'), clip: { x: 280, y: 660, width: 110, height: 110 } });
  // 3) пули и вспышка каждого оружия (кадр замораживается сразу после выстрела)
  const ws = ['pistol', 'shotgun', 'smg', 'laser', 'rocket', 'banhammer', 'mute'];
  for (const w of ws) {
    await pg.evaluate(w => {
      S.paused = false; S.bullets = []; S.parts = []; S.floats = []; setWeapon(w); S.wTime = 9; S.fireCd = 0; for (const k in S.buff) S.buff[k] = 0;
      S.p.x = VW / 2 - 11; S.p.y = S.camY + VH * .6; S.p.vy = -10; firing = true;
      S.bubbles = S.bubbles.filter(b => b.y > S.p.y + 40); S.enemies = []; S.topY = -1e9;   // над героем пусто, чтобы пули было видно
    }, w);
    await pg.waitForTimeout(110);
    const nb = await pg.evaluate(() => { firing = false; S.paused = true; return S.bullets.map(u => Math.round(u.y - S.p.y)).join(','); });
    if (process.env.DEBUG) console.log(w, nb);
    await pg.waitForTimeout(350);   // кадр на паузе успевает перерисоваться
    const p = await pg.evaluate(() => ({ x: S.p.x, y: S.p.y - S.camY }));
    await pg.screenshot({ path: path.join(OUT, `art-ingame-4-shot-${w}.png`), clip: { x: Math.max(0, p.x - 50), y: Math.max(0, p.y - 250), width: 120, height: 320 } });
  }
  await b.close();
  console.log('ok', types.length, 'pickups,', ws.length, 'weapons');
})();
