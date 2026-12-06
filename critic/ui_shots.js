// Снимки экранов прогресса (этап 5): подарок, старт, магазин, прогресс, конец игры с «Продолжить», скины в игре, всплывашка.
// Запуск: node critic/ui_shots.js  → critic/out/ui-*.png
const { chromium } = require('playwright');
const path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = path.join(__dirname, 'out');
const GAME = 'file://' + path.join(ROOT, 'vverh-po-chatu', 'index.html');
(async () => {
  const b = await chromium.launch();
  for (const vp of [{ n: '360', w: 360, h: 640 }, { n: '390', w: 390, h: 780 }]) {
    const pg = await b.newPage({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: 2 });
    const errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.goto(GAME); await pg.waitForTimeout(700);
    const shot = async name => pg.screenshot({ path: path.join(OUT, `ui-${vp.n}-${name}.png`) });
    if (await pg.isVisible('#gift')) { await shot('1-gift'); await pg.click('#giftOpen'); await pg.waitForTimeout(400); await shot('1-gift-open'); await pg.click('#giftOpen'); }
    await shot('2-start');
    // даём звёздочек и немного прогресса, чтобы увидеть магазин в разных состояниях
    await pg.evaluate(() => { PRO.stars = 420; PRO.up.shotgun = 2; PRO.up.pistol = 1; PRO.st.kill = 7; PRO.st.voiceJump = 40; PRO.ach['first-blood'] = '1'; showStars(); });
    await pg.click('#toShop'); await pg.waitForTimeout(200); await shot('3-shop');
    await pg.evaluate(() => { const el = document.getElementById('shop'); el.scrollTop = el.scrollHeight; }); await pg.waitForTimeout(100); await shot('3-shop-bottom');
    await pg.click('[data-skin="neon"]'); await pg.click('[data-sw="laser"]'); await pg.waitForTimeout(100);
    await pg.evaluate(() => { document.getElementById('shop').scrollTop = 0; }); await shot('4-shop-bought');
    await pg.click('#shopBack'); await pg.click('#toProgress'); await pg.waitForTimeout(200); await shot('5-progress');
    await pg.evaluate(() => { const el = document.getElementById('progress'); el.scrollTop = el.scrollHeight; }); await shot('5-progress-bottom');
    await pg.click('#progressBack'); await pg.click('#play'); await pg.waitForTimeout(200); await pg.click('#lvlList .lvl'); await pg.waitForTimeout(1500);
    await pg.evaluate(() => { addStars(3, S.p.x, S.p.y - 30); ev('spam', 99); }); await pg.waitForTimeout(600); await shot('6-game-skin-toast');
    await pg.evaluate(() => { S.inv = 0; S.lives = 1; hurt(); }); await pg.waitForTimeout(900); await shot('7-over-revive');
    if (await pg.isVisible('#revive')) { await pg.click('#revive'); await pg.waitForTimeout(800); await shot('8-revived'); }
    console.log(vp.n, 'errors:', errs.length ? errs : 'none', 'stars', await pg.evaluate(() => PRO.stars));
    await pg.close();
  }
  await b.close();
})();
