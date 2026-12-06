// Сервер Chat Climber (Cloudflare Worker) — этап 8 «Деньги».
// Что делает:
//   POST /api/invoice  — счёт в Telegram Stars (XTR) на пакет звёздочек или донат; игрок проверяется по initData
//   POST /api/sync     — отдаёт игроку оплаченные покупки и награды за приглашённых друзей
//   POST /api/ack      — игрок подтверждает, что получил их (после этого они удаляются из очереди)
//   POST /api/score    — рекорд игрока (сохраняется, только если он лучше прежнего)
//   POST /api/top      — рейтинг: общий топ-50 и друзья (кого игрок позвал и кто позвал его)
//   POST /webhook      — обновления от Telegram: pre_checkout_query, successful_payment, /start, /paysupport
//   GET  /setup?key=…  — один раз ставит вебхук бота на этот сервер
// Секреты (Settings → Variables): BOT_TOKEN, WEBHOOK_SECRET. Хранилище KV с привязкой DB.
// В этом файле нет токена: он хранится только в настройках Cloudflare.

const GAME_ORIGIN = 'https://alexbunx.github.io';
const APP_LINK = 'https://t.me/ab_kisa_bot/chatclimber';
const CHANNEL = 'https://t.me/apka_lab';
const REF_REWARD = 100;                     // звёздочек пригласившему за каждого нового игрока
const TOP_N = 50, MAX_SCORE = 1e6, MAX_FRIENDS = 200;   // размер топа, предел очков, предел списка друзей
const ITEMS = {                             // xtr — цена в Telegram Stars, stars — звёздочки в игре
  pack_s:     { xtr: 25,  stars: 500,  ru: ['Мешочек звёздочек', '500 ⭐ в Chat Climber'], en: ['Pouch of stars', '500 ⭐ in Chat Climber'] },
  pack_m:     { xtr: 60,  stars: 1500, ru: ['Сундук звёздочек', '1500 ⭐ в Chat Climber'], en: ['Chest of stars', '1500 ⭐ in Chat Climber'] },
  pack_l:     { xtr: 130, stars: 4000, ru: ['Гора звёздочек', '4000 ⭐ в Chat Climber'], en: ['Mountain of stars', '4000 ⭐ in Chat Climber'] },
  donate_50:  { xtr: 50,  stars: 0, donate: true, ru: ['Спасибо разработчику', 'Поддержать игру и канал «Апка»'], en: ['Thank the developer', 'Support the game and the Apka channel'] },
  donate_150: { xtr: 150, stars: 0, donate: true, ru: ['Большое спасибо', 'Поддержать игру и канал «Апка»'], en: ['Big thanks', 'Support the game and the Apka channel'] },
  donate_500: { xtr: 500, stars: 0, donate: true, ru: ['Огромное спасибо', 'Поддержать игру и канал «Апка»'], en: ['Huge thanks', 'Support the game and the Apka channel'] },
};

const enc = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
async function hmac(key, data) {
  const k = await crypto.subtle.importKey('raw', typeof key === 'string' ? enc.encode(key) : key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return crypto.subtle.sign('HMAC', k, enc.encode(data));
}
// проверка initData по документации Telegram: HMAC-SHA256(data_check_string, HMAC-SHA256(bot_token, "WebAppData"))
async function checkInit(initData, token) {
  if (!initData) return null;
  const p = new URLSearchParams(initData), hash = p.get('hash'); p.delete('hash');
  const dcs = [...p.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join('\n');
  const sig = hex(await hmac(await hmac('WebAppData', token), dcs));
  if (!hash || sig !== hash) return null;
  if (Date.now() / 1000 - +p.get('auth_date') > 86400) return null;          // initData не старше суток
  const user = JSON.parse(p.get('user') || 'null');
  return user && user.id ? { user, startParam: p.get('start_param') || '' } : null;
}
const tgApi = (env, method, body) => fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json());
const cors = { 'access-control-allow-origin': GAME_ORIGIN, 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type' };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', ...cors } });
async function pending(env, uid) { return JSON.parse((await env.DB.get(`pend:${uid}`)) || '[]'); }
async function getJ(env, k, def) { try { return JSON.parse((await env.DB.get(k)) || 'null') ?? def; } catch (e) { return def; } }
async function addFriend(env, a, b) {
  const list = await getJ(env, `fr:${a}`, []);
  if (!list.includes(b) && list.length < MAX_FRIENDS) { list.push(b); await env.DB.put(`fr:${a}`, JSON.stringify(list)); }
}
const shortName = u => String(u.first_name || u.username || 'Player').replace(/\s+/g, ' ').trim().slice(0, 20);
async function pushPending(env, uid, grant) { const list = await pending(env, uid); list.push(grant); await env.DB.put(`pend:${uid}`, JSON.stringify(list)); }

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });

    if (url.pathname === '/setup') {                    // открыть один раз в браузере: /setup?key=<WEBHOOK_SECRET>
      if (url.searchParams.get('key') !== env.WEBHOOK_SECRET) return new Response('no', { status: 403 });
      const r = await tgApi(env, 'setWebhook', { url: `${url.origin}/webhook`, secret_token: env.WEBHOOK_SECRET,
        allowed_updates: ['message', 'pre_checkout_query'] });
      // меню команд бота (кнопка «Меню»): только то, на что отвечает этот сервер
      const cmds = {
        ru: [{ command: 'start', description: 'Играть в Chat Climber' }, { command: 'paysupport', description: 'Помощь с оплатой' }],
        en: [{ command: 'start', description: 'Play Chat Climber' }, { command: 'paysupport', description: 'Payment support' }] };
      const menu = [];
      for (const scope of [{ type: 'default' }, { type: 'all_private_chats' }]) {
        menu.push(await tgApi(env, 'setMyCommands', { commands: cmds.en, scope }));
        menu.push(await tgApi(env, 'setMyCommands', { commands: cmds.ru, scope, language_code: 'ru' }));
      }
      return new Response(JSON.stringify({ webhook: r, menu: menu.every(x => x.ok) }), { headers: { 'content-type': 'application/json' } });
    }

    if (url.pathname === '/webhook' && req.method === 'POST') {
      if (req.headers.get('x-telegram-bot-api-secret-token') !== env.WEBHOOK_SECRET) return new Response('no', { status: 403 });
      const u = await req.json();
      if (u.pre_checkout_query) {
        const q = u.pre_checkout_query; let ok = false;
        try { const pl = JSON.parse(q.invoice_payload); ok = !!ITEMS[pl.i] && pl.u === q.from.id && q.total_amount === ITEMS[pl.i].xtr && q.currency === 'XTR'; } catch (e) {}
        await tgApi(env, 'answerPreCheckoutQuery', ok ? { pre_checkout_query_id: q.id, ok: true } : { pre_checkout_query_id: q.id, ok: false, error_message: 'Item not available' });
        return new Response('ok');
      }
      const m = u.message;
      if (m && m.successful_payment) {
        const sp = m.successful_payment, pl = JSON.parse(sp.invoice_payload), it = ITEMS[pl.i];
        const charge = sp.telegram_payment_charge_id;
        if (it && !(await env.DB.get(`pay:${charge}`))) {           // одна оплата — одна выдача
          await env.DB.put(`pay:${charge}`, JSON.stringify({ uid: m.from.id, item: pl.i, xtr: sp.total_amount, t: Date.now() }));
          await pushPending(env, m.from.id, { id: charge, item: pl.i, stars: it.stars, donate: !!it.donate });
        }
        return new Response('ok');
      }
      if (m && m.text) {
        const ru = (m.from.language_code || '').startsWith('ru');
        if (m.text.startsWith('/paysupport')) {
          await tgApi(env, 'sendMessage', { chat_id: m.chat.id, text: ru
            ? `Вопрос по оплате? Напиши в канал ${CHANNEL} или ответь здесь: опиши покупку и дату, разберёмся и при необходимости вернём Stars.`
            : `Payment question? Write to ${CHANNEL} or reply here with the purchase and date; we will sort it out and refund Stars if needed.` });
        } else if (m.text.startsWith('/start')) {
          await tgApi(env, 'sendMessage', { chat_id: m.chat.id, text: ru
            ? '💬🔫 Chat Climber: прыгай по переписке и расстреливай всё, что бесит.' : '💬🔫 Chat Climber: jump up the chat and shoot everything that annoys you.',
            reply_markup: { inline_keyboard: [[{ text: ru ? '▶️ Играть' : '▶️ Play', url: APP_LINK }], [{ text: ru ? '📣 Канал «Апка»' : '📣 Apka channel', url: CHANNEL }]] } });
        }
      }
      return new Response('ok');
    }

    if (url.pathname.startsWith('/api/') && req.method === 'POST') {
      let body; try { body = await req.json(); } catch (e) { return json({ error: 'bad json' }, 400); }
      const who = await checkInit(body.initData, env.BOT_TOKEN);
      if (!who) return json({ error: 'auth' }, 401);
      const uid = who.user.id;

      if (url.pathname === '/api/invoice') {
        const it = ITEMS[body.item]; if (!it) return json({ error: 'item' }, 400);
        const [title, description] = it[body.lang === 'ru' ? 'ru' : 'en'];
        const r = await tgApi(env, 'createInvoiceLink', { title, description, currency: 'XTR', provider_token: '',
          payload: JSON.stringify({ u: uid, i: body.item, n: crypto.randomUUID().slice(0, 8) }), prices: [{ label: title, amount: it.xtr }] });
        return r.ok ? json({ link: r.result }) : json({ error: 'telegram', detail: r.description }, 502);
      }

      if (url.pathname === '/api/sync') {
        // новый игрок по реферальной ссылке: пригласившему — награда (один раз на игрока)
        if (!(await env.DB.get(`seen:${uid}`))) {
          await env.DB.put(`seen:${uid}`, String(Date.now()));
          const m = /^r(\d+)$/.exec(who.startParam);
          if (m && +m[1] !== uid) {
            await pushPending(env, +m[1], { id: `ref:${uid}`, item: 'ref', stars: REF_REWARD });
            await addFriend(env, +m[1], uid); await addFriend(env, uid, +m[1]);      // друзья для рейтинга
          }
        }
        return json({ grants: await pending(env, uid) });
      }

      if (url.pathname === '/api/score') {
        const sc = Math.floor(+body.score || 0);
        if (!(sc > 0 && sc <= MAX_SCORE)) return json({ error: 'score' }, 400);
        const old = await getJ(env, `best:${uid}`, null), n = shortName(who.user);
        if (old && old.s >= sc) return json({ best: old.s });
        await env.DB.put(`best:${uid}`, JSON.stringify({ s: sc, n }));
        const top = (await getJ(env, 'top', [])).filter(r => r.u !== uid);
        if (top.length < TOP_N || sc > top[top.length - 1].s) {
          top.push({ u: uid, n, s: sc }); top.sort((a, b) => b.s - a.s);
          await env.DB.put('top', JSON.stringify(top.slice(0, TOP_N)));
        }
        return json({ best: sc });
      }

      if (url.pathname === '/api/top') {
        const ids = [uid, ...(await getJ(env, `fr:${uid}`, []))].slice(0, 60);
        const rows = await Promise.all(ids.map(async id => { const b = await getJ(env, `best:${id}`, null); return b ? { u: id, n: b.n, s: b.s } : null; }));
        const friends = rows.filter(Boolean).sort((a, b) => b.s - a.s);
        return json({ top: await getJ(env, 'top', []), friends, me: uid });
      }

      if (url.pathname === '/api/ack') {
        const ids = new Set(body.ids || []);
        const left = (await pending(env, uid)).filter(g => !ids.has(g.id));
        if (left.length) await env.DB.put(`pend:${uid}`, JSON.stringify(left)); else await env.DB.delete(`pend:${uid}`);
        return json({ ok: true });
      }
    }
    return new Response('Chat Climber server', { status: url.pathname === '/' ? 200 : 404 });
  },
};
