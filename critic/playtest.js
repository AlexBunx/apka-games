// Автотест-критик для «Chat Climber».
// Запуск: node critic/playtest.js  (нужен Playwright с Chromium)
// Результат: critic/out/report.md, critic/out/report.json, скриншоты critic/out/*.png
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const GAME = 'file://' + path.join(ROOT, 'vverh-po-chatu', 'index.html');
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });

const VIEWPORTS = [
  { name: 'small-360', width: 360, height: 740 },
  { name: 'iphone-390', width: 390, height: 844 },
  { name: 'big-430', width: 430, height: 932 },
];
// тёмная тема Telegram: так игра выглядит у пользователей с ночным режимом
const DARK_THEME = {
  '--tg-theme-bg-color': '#17212b', '--tg-theme-secondary-bg-color': '#232e3c',
  '--tg-theme-text-color': '#f5f5f5', '--tg-theme-hint-color': '#708499',
  '--tg-theme-button-color': '#5288c1', '--tg-theme-button-text-color': '#ffffff',
};
const RUN_SECONDS = 25;
const JUMP_LIMIT = 215; // px: выше этого человечек не допрыгнет

// бот: прыгает на самый высокий достижимый пузырь, стреляет по врагам над головой, ловит оружие
const BOT = () => {
  window.__stats = { frames: 0, slow: 0, shots: 0 };
  let last = performance.now();
  (function tick(t) { const d = t - last; last = t; __stats.frames++; if (d > 34) __stats.slow++; requestAnimationFrame(tick); })(last);
  setInterval(() => {
    if (!S || !S.running) return;
    const pl = S.p, foot = pl.y + pl.h;
    const reach = S.bubbles.filter(b => !b.dead && b.y < foot - 10 && b.y > foot - 200).sort((a, b) => a.y - b.y)[0];
    const below = S.bubbles.filter(b => !b.dead && b.y >= foot - 10).sort((a, b) => a.y - b.y)[0];
    const t = (pl.vy < 0 || (reach && foot < reach.y + 5)) ? reach : below;
    const k = S.pickups.find(k => Math.abs(k.y - pl.y) < 140);
    if (k) targetX = k.x; else if (t) targetX = t.x + t.w / 2 - pl.w / 2;
    firing = S.enemies.some(e => !e.dead && e.y < pl.y && e.y > pl.y - 420 && Math.abs(e.x + e.w / 2 - pl.x) < e.w / 2 + 20);
  }, 40);
};

// проверки раскладки, считаются внутри страницы
const AUDIT = (JUMP) => {
  const B = S.bubbles.filter(b => !b.dead);
  const r = { overlaps: 0, gaps: [], textOverflow: [], offscreen: 0 };
  for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
    const a = B[i], c = B[j];
    if (a.x < c.x + c.w && a.x + a.w > c.x && a.y < c.y + c.h && a.y + a.h > c.y) r.overlaps++;
  }
  // сбитое сообщение вот-вот вернётся («печатает…»), его место считаем занятым
  const tops = B.map(b => b.y).concat(S.respawn.map(r => r.y - (r.h || 40))).sort((a, b) => b - a);
  for (let i = 1; i < tops.length; i++) if (tops[i - 1] - tops[i] > JUMP) r.gaps.push(Math.round(tops[i - 1] - tops[i]));
  for (const b of B) {
    if (b.x < 0 || b.x + b.w > VW + 1) r.offscreen++;
    if (b.kind === 'text') {
      ctx.font = '15px -apple-system, Segoe UI, Roboto, sans-serif';
      const room = b.w - (b.side === 'out' ? 82 : 64);
      if (ctx.measureText(b.text).width > room + 1) r.textOverflow.push(b.text);
    }
  }
  return r;
};

(async () => {
  const browser = await chromium.launch();
  const findings = [];
  const runs = [];
  for (const vp of VIEWPORTS) for (const theme of ['light', 'dark']) {
    const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !/telegram-web-app|ERR_|Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await page.goto(GAME, { waitUntil: 'domcontentloaded' });
    if (theme === 'dark') await page.evaluate(v => { for (const k in v) document.documentElement.style.setProperty(k, v[k]); }, DARK_THEME);
    await page.waitForTimeout(400);
    const tag = `${vp.name}-${theme}`;
    await page.screenshot({ path: path.join(OUT, `${tag}-1-start.png`) });

    // размеры кнопок для пальца
    const fire = await page.locator('#fire').boundingBox();
    if (fire && (fire.width < 44 || fire.height < 44)) findings.push({ sev: 'high', area: 'UX', vp: tag, text: `Кнопка огня меньше 44px (${fire.width}×${fire.height})` });

    // подарок за вход (этап 5) показывается при первом запуске за день: открываем и забираем
    await page.waitForTimeout(500);
    if (await page.isVisible('#gift')) { await page.screenshot({ path: path.join(OUT, `${tag}-0-gift.png`) }); await page.click('#giftOpen'); await page.waitForTimeout(300); await page.click('#giftOpen'); }
    await page.click('#play');
    await page.click('#lvlList .lvl');   // первый чат из списка
    await page.evaluate(BOT);
    const audits = [];
    let deaths = [], wins = [];
    for (let s = 0; s < RUN_SECONDS; s += 5) {
      await page.waitForTimeout(5000);
      audits.push(await page.evaluate(AUDIT, JUMP_LIMIT));
      if (s === 5) await page.screenshot({ path: path.join(OUT, `${tag}-2-play.png`) });
      // кадр героя из самой игры для критика героя (HERO_CRITIC п.8)
      if (s === 5 || s === 15) {
        const hb = await page.evaluate(async () => { S.paused = true; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); return { x: S.p.x, y: S.p.y - S.camY, w: S.p.w, h: S.p.h }; });   // кадр замораживаем без оверлея паузы
        const clip = { x: Math.max(0, hb.x - 26), y: Math.max(0, hb.y - 36), width: 74, height: 84 };
        if (clip.y + clip.height < vp.height && clip.x + clip.width < vp.width) await page.screenshot({ path: path.join(OUT, `hero-ingame-${tag}-${s}.png`), clip });
        await page.evaluate(() => { S.paused = false; });
      }
      const st = await page.evaluate(() => ({ running: S.running, paused: !!S.paused, won: !document.getElementById('win').classList.contains('hidden'), why: document.getElementById('overWhy').textContent, level: S.level }));
      if (st.won) { wins.push(st.level); await page.screenshot({ path: path.join(OUT, `${tag}-3-win.png`) }); await page.click('#next'); }
      else if (!st.running) { deaths.push(st.why); await page.screenshot({ path: path.join(OUT, `${tag}-3-over.png`) }); await page.click('#again'); }
    }
    const res = await page.evaluate(() => ({ passed: S.passed, total: S.total, level: S.level, h: S.maxH, score: S.score, kills: S.kills, frames: __stats.frames, slow: __stats.slow }));
    await page.screenshot({ path: path.join(OUT, `${tag}-4-late.png`) });
    const sum = audits.reduce((a, x) => ({ overlaps: a.overlaps + x.overlaps, gaps: a.gaps.concat(x.gaps), textOverflow: a.textOverflow.concat(x.textOverflow), offscreen: a.offscreen + x.offscreen }), { overlaps: 0, gaps: [], textOverflow: [], offscreen: 0 });
    const slowPct = Math.round(100 * res.slow / Math.max(1, res.frames));
    runs.push({ tag, ...res, slowPct, deaths, wins, errors, ...sum });

    if (errors.length) findings.push({ sev: 'high', area: 'Код', vp: tag, text: `Ошибки JS: ${[...new Set(errors)].slice(0, 3).join(' | ')}` });
    if (sum.overlaps) findings.push({ sev: 'medium', area: 'Раскладка', vp: tag, text: `Сообщения налезают друг на друга: ${sum.overlaps} раз` });
    if (sum.gaps.length) findings.push({ sev: 'high', area: 'Геймплей', vp: tag, text: `Недопрыгиваемые промежутки (>${JUMP_LIMIT}px): ${sum.gaps.slice(0, 5).join(', ')}` });
    if (sum.textOverflow.length) findings.push({ sev: 'medium', area: 'Дизайн', vp: tag, text: `Текст не влезает в пузырь: ${[...new Set(sum.textOverflow)].slice(0, 5).join(' / ')}` });
    if (sum.offscreen) findings.push({ sev: 'medium', area: 'Раскладка', vp: tag, text: `Пузыри выходят за край экрана: ${sum.offscreen}` });
    if (slowPct > 10) findings.push({ sev: 'medium', area: 'Скорость', vp: tag, text: `Медленные кадры: ${slowPct}%` });
    if (res.h < 120 && !wins.length) findings.push({ sev: 'medium', area: 'Геймплей', vp: tag, text: `Бот поднялся только на ${res.h} за ${RUN_SECONDS} с: слишком сложно или застревает` });
    await page.close();
  }
  await browser.close();

  const md = [
    `# Отчёт критика — ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`, '',
    '## Прогоны бота', '', '| экран/тема | чат (уровень) | пройдено сообщений | высота | очки | сбито | пройдено чатов | смерти | медленные кадры |', '|---|---|---|---|---|---|---|---|---|',
    ...runs.map(r => `| ${r.tag} | ${r.level + 1} | ${r.passed}/${r.total} | ${r.h} | ${r.score} | ${r.kills} | ${r.wins.length} | ${r.deaths.length ? r.deaths.join('; ') : '—'} | ${r.slowPct}% |`),
    '', '## Автоматические находки', '',
    ...(findings.length ? findings.map(f => `- **[${f.sev}] ${f.area}** (${f.vp}): ${f.text}`) : ['Автопроверки ничего не нашли. Остаётся визуальный разбор скриншотов по CRITIC.md.']),
    '', 'Скриншоты: `critic/out/*.png`.',
  ].join('\n');
  fs.writeFileSync(path.join(OUT, 'report.md'), md);
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify({ runs, findings }, null, 2));
  console.log(md);
})();
