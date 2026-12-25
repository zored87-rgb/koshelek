'use strict';
/* Плитка: название, иконка, уточнения. Уточнение = [подпись, строка листа «расходы»]. */
const CATS = [
  ['Продукты', 'shopping-basket', [['', 'еда']]],
  ['Кафе', 'utensils', [['', 'еда']]],
  ['Транспорт', 'bus', [['', 'транспорт']]],
  ['Дом', 'sofa', [['для дома', 'дом'], ['техника', 'техника']]],
  ['Квартира', 'key-round', [['аренда', 'квартира'], ['коммуналка', 'квартира'], ['связь', 'квартира']]],
  ['Здоровье', 'heart-pulse', [['', 'здоровье']]],
  ['Одежда, уход', 'shirt', [['одежда', 'одежда'], ['уход', 'уход']]],
  ['Привычки', 'cigarette', [['сигареты', 'сигареты'], ['алкоголь', 'алкоголь']]],
  ['Досуг', 'ticket', [['досуг', 'досуг'], ['театр', 'театр']]],
  ['Подарки', 'gift', [['', 'подарки']]],
  ['Работа, учёба', 'briefcase', [['для работы', 'работа'], ['учёба', 'развитие']]],
  ['Прочее', 'ellipsis', [['другое', 'другое'], ['документы', 'документы'], ['банк', 'банк']]],
];
const MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
const SEP = ' · ', COMMON = 'Общее';
/** Строка листа «расходы» → плитка. Еда из прошлых месяцев не делится на продукты и кафе. */
const groupOf = cat => cat === 'еда' ? 'Еда' : (CATS.find(c => c[2].some(x => x[1] === cat)) || ['Прочее'])[0];

/** Сим-карты в сводке отдельно от аренды. */
const fixedName = n => n === 'связь' ? 'Сим-карты' : 'Квартира';

/* ---------- хранение ---------- */
const load = (k, d) => { try { return JSON.parse(localStorage.getItem('k.' + k)) ?? d; } catch { return d; } };
const store = (k, v) => localStorage.setItem('k.' + k, JSON.stringify(v));
let entries = load('entries', []), pending = load('pending', {}), projects = load('projects', {}),
  people = load('people', ['Кристиан', 'Крис']), conf = load('conf', {}), base = load('base', {});
let syncError = '', syncing = null;

const API_OK = /^(https:\/\/script\.google\.com\/|http:\/\/localhost)/;
/** Личная ссылка из таблицы: …#api=…&k=…&u=Имя */
function readLink(link) {
  const q = new URLSearchParams(String(link).split('#')[1] || ''), api = q.get('api') || '', key = q.get('k');
  return API_OK.test(api) && key ? { api, key, who: q.get('u') } : null;
}
const invite = readLink(location.hash);
if (invite && (invite.api !== conf.api || invite.key !== conf.key) && (!conf.key || invite.key === conf.key || confirm('Телефон уже подключён к таблице. Подключить к другой, из этой ссылки?'))) { conf = { ...conf, ...invite }; store('conf', conf); }
if (!people.includes(conf.who)) conf.who = people[0];
// Оформление у каждого телефона своё: у Крис яркое, у Кристиана спокойное, пока не выбрали сами
const look = () => conf.look || (conf.who === 'Крис' ? 'dopa' : 'min');

/* ---------- мелочи ---------- */
const $ = s => document.querySelector(s);
function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'pressed') e.setAttribute('aria-pressed', !!v);
    else if (v !== undefined && v !== false && v !== null) e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat().filter(x => x !== null && x !== undefined && x !== false));
  return e;
}
const euro = (n, sign = '€') => (n < 0 ? '−' : '') + Math.round(Math.abs(n)).toLocaleString('ru-RU') + ' ' + sign;
const monthName = m => MONTHS[m.slice(5, 7) - 1], cap = t => t[0].toUpperCase() + t.slice(1);
const plural = (n, a, b, c) => n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? b : c;
const icon = n => { const t = document.createElement('template'); t.innerHTML = ICONS[n]; return t.content.firstChild; };
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = () => iso(new Date());
const money = n => n.toLocaleString('ru-RU', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }) + ' €';
const hrs = n => n.toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + ' ч';
const num = s => parseFloat(s.replace(',', '.')) || 0;
const newId = () => Date.now().toString(36) + '-' + [...crypto.getRandomValues(new Uint8Array(6))].map(b => b.toString(16).padStart(2, '0')).join('');
function dayName(d) {
  if (d === today()) return 'Сегодня';
  const y = new Date(); y.setDate(y.getDate() - 1);
  if (d === iso(y)) return 'Вчера';
  return new Date(d + 'T12:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', ...(d.slice(0, 4) !== today().slice(0, 4) && { year: 'numeric' }) });
}
let toastTimer;
function toast(msg, act, fn) {
  $('#toast').replaceChildren(h('span', {}, msg), act ? h('button', { onclick: () => { $('#toast').classList.remove('show'); fn(); } }, act) : '');
  $('#toast').classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $('#toast').classList.remove('show'), act ? 4000 : 3000);
}

/* ---------- записи и обмен с таблицей ---------- */
function put(change) {
  const old = entries.find(e => e.id === change.id);
  // Время правки решает спор двух телефонов; часы могли отставать, поэтому оно всегда больше прежнего
  change = { ...change, ts: Math.max(Date.now(), (old?.ts || 0) + 1, (pending[change.id]?.ts || 0) + 1), rev: base.rev };
  entries = entries.filter(e => e.id !== change.id);
  if (!change.deleted) entries.push(change);
  pending[change.id] = change;
  store('entries', entries); store('pending', pending);
  sync();
}
/** Запрос с пределом по времени, ответ сразу дочитан: связь рвётся и посередине. Без AbortSignal.timeout: на iPhone до iOS 16 его нет. */
async function ask(url, opt, ms) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(url, { ...opt, signal: c.signal }); return { ok: r.ok, status: r.status, text: await r.text() }; }
  catch (e) { throw Object.assign(new Error(c.signal.aborted ? 'Таблица долго не отвечает.' : ''), { net: true, slow: c.signal.aborted }); }
  finally { clearTimeout(t); }
}
/** Телефон часто роняет первый запрос после сна или смены сети, поэтому пробуем трижды. Действия (op) не повторяем: они могли уже выполниться. */
async function send(body, tries) {
  for (let i = 1; ; i++) {
    try { return await ask(conf.api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body }, 60000); } // text/plain: на предварительный запрос Apps Script не отвечает
    catch (e) { if (e.slow || i >= tries || !navigator.onLine) throw e; await new Promise(r => { wake = r; setTimeout(r, i * 1500); }); }
  }
}
/** Что именно не работает: таблица, доступ к Google или весь интернет. */
async function whyNoNet() {
  if (!navigator.onLine) return 'Нет связи.';
  const up = (url, opt) => ask(url, { cache: 'no-store', ...opt }, 8000).then(() => true, () => false);
  if (await up(conf.api, { mode: 'no-cors' })) return 'Интернет есть, но таблица не ответила. Если повторяется, возьми в таблице новую личную ссылку (меню «Кошелёк») и вставь её в настройках.';
  if (await up('sw.js?' + Date.now())) return 'Интернет есть, но телефон не пускает приложение к Google. Проверь VPN и блокировщик рекламы.';
  return 'Нет связи.';
}
let retry = 0, wake;
const state = () => conf.key ? syncError || (Object.keys(pending).length ? 'Есть записи, которые ещё не ушли в таблицу.' : 'Подключена, всё отправлено.') : 'Не подключена. Открой таблицу на компьютере: меню «Кошелёк» → «Ссылки для телефонов». Скопируй свою ссылку и вставь сюда.';

/** Отправляет накопленное и забирает общее. op = действие, которому нужна связь. Возвращает true, если таблица ответила. */
async function sync(op) {
  if (!conf.api || !conf.key) return false;
  while (syncing) { if (!op) { wake?.(); return false; } await syncing; }
  let done;
  syncing = new Promise(r => { done = r; });
  const sent = { ...pending };
  let again = false, ok = false, lost = false;
  try {
    const r = await send(JSON.stringify({ key: conf.key, changes: Object.values(sent), op }), op ? 1 : 3);
    if (!r.ok) throw new Error('Таблица ответила ошибкой ' + r.status);
    let a; try { a = JSON.parse(r.text); } catch { throw new Error('Таблица ответила непонятно. Проверь ссылку подключения.'); }
    if (!a.ok) throw new Error(a.error);
    const bad = new Map(a.rejected.map(x => [x.id, x.why]));
    for (const id in sent) if (pending[id] === sent[id] && !bad.has(id)) delete pending[id];
    const mine = Object.values(pending);
    entries = a.entries.filter(e => !pending[e.id]).concat(mine.filter(e => !e.deleted));
    projects = a.projects; people = a.people; base = a.base;
    for (const [k, v] of Object.entries({ entries, pending, projects, people, base })) store(k, v);
    syncError = bad.size ? 'Таблица не приняла запись: ' + [...bad.values()][0] : '';
    if (a.stale.length) toast('Эту запись позже изменили на другом телефоне. Оставил ту правку.');
    again = mine.some(e => sent[e.id] !== e);
    ok = true;
  } catch (e) {
    const bug = !e.net && e.name !== 'Error'; lost = !!e.net; if (bug) console.error(e);
    syncError = e.net ? (e.slow ? e.message : await whyNoNet()) + ' Записи сохранены в телефоне и уйдут сами.' : bug ? 'Сбой в приложении: ' + e.message : e.message;
  }
  syncing = null; done();
  clearTimeout(retry); if (lost && !document.hidden) retry = setTimeout(() => sync(), 30000);
  if ($('#state')) $('#state').textContent = state();
  if (!['add', 'setup', 'job', 'check', 'debt'].includes(tab)) render();
  if (again) sync();
  return ok;
}
// Вторая открытая вкладка того же телефона не должна затирать записи первой
addEventListener('storage', () => { entries = load('entries', []); pending = load('pending', {}); if (tab !== 'add') render(); });
addEventListener('online', () => sync());
document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });

/* ---------- экран «Добавить» ---------- */
let tab = 'add', month = today().slice(0, 7), filter = '';
let f;
const blank = (kind = OUT) => ({ kind, who: conf.who, amount: '', hours: '', field: 'amount', tile: null, sub: 0, job: null, newJob: false, date: null, note: '', noteOpen: false, id: null });
f = blank();

function jobList(who) {
  const own = entries.filter(e => e.kind === IN && e.who === who).sort((a, b) => b.date.localeCompare(a.date)).map(e => e.cat);
  return [...new Set([...own, ...(projects[who] || []), ...(f.job && f.who === who ? [f.job] : [])])];
}
function press(k) {
  let v = f[f.field];
  if (k === '<') v = v.slice(0, -1);
  else if (k === ',') { if (!v.includes(',')) v = (v || '0') + ','; }
  else if (/,\d\d$/.test(v) || v.replace(/,.*/, '').length >= 6 && !v.includes(',')) return;
  else v = (v === '0' ? '' : v) + k;
  f[f.field] = v; render();
}
function pickJob(name) { f.job = name; if (!f.hours) f.field = 'hours'; render(); }
const cleanName = t => t.replace(/[*?~]/g, '').replace(/^[\s=<>+@'-]+/, '').trim().slice(0, 60);
function addJob(e) {
  e.preventDefault();
  const n = cleanName(e.target.elements.job.value);
  if (!n) return toast('Напиши название работы');
  f.newJob = false;
  pickJob(jobList(f.who).find(x => x.toLowerCase() === n.toLowerCase()) || n);
}
function save() {
  const work = f.kind === IN;
  if (work && f.field === 'hours' && f.hours && !f.amount) { f.field = 'amount'; return render(); }
  if (work ? !f.job : f.tile === null) return toast(work ? 'Выбери работу' : 'Выбери категорию');
  const amount = num(f.amount), hours = work ? num(f.hours) : 0;
  if (!amount && !(work && hours)) return toast('Введи сумму');
  const c = work ? null : CATS[f.tile], s = c && c[2][f.sub];
  const e = { id: f.id || newId(), date: f.date || today(), kind: f.kind, who: f.who, cat: work ? f.job : s[1], detail: work ? '' : c[0] + (s[0] ? SEP + s[0] : ''), amount, hours, note: f.note.trim() };
  const old = f.id && entries.find(x => x.id === f.id);
  put(e);
  f = blank(f.kind);
  if (old) tab = 'log';
  render();
  if (!old) cheer();
  toast(`${old ? 'Исправлено' : 'Записано'}: ${title(e)}, ${money(amount)}`, 'Отменить', () => { put(old || { id: e.id, deleted: true }); render(); });
}
function edit(e) {
  const [t, s] = e.detail.split(SEP);
  let tile = CATS.findIndex(c => c[0] === t);
  if (tile < 0) tile = CATS.findIndex(c => c[2].some(x => x[1] === e.cat));
  if (tile < 0) tile = CATS.length - 1;
  f = { ...blank(e.kind), who: e.who, amount: String(e.amount || '').replace('.', ','), hours: String(e.hours || '').replace('.', ','), tile: e.kind === OUT ? tile : null, sub: Math.max(0, CATS[tile][2].findIndex(x => s ? x[0] === s : x[1] === e.cat)), job: e.kind === IN ? e.cat : null, date: e.date, note: e.note, noteOpen: !!e.note, id: e.id };
  tab = 'add'; render();
}
function remove() {
  const old = entries.find(x => x.id === f.id);
  f = blank(); tab = 'log';
  if (old) { put({ id: old.id, deleted: true }); toast('Удалено: ' + title(old), 'Вернуть', () => { put(old); render(); }); }
  render();
}
const title = e => e.kind !== OUT ? e.cat : e.detail || cap(e.cat);
/** Значок. В дофаминовом оформлении это наклейка: своя форма и пара цветов у каждой категории. */
const art = (c, name = '') => { const i = CATS.indexOf(c); return h('span', { class: `st c${i < 0 ? [...name].reduce((s, x) => s + x.codePointAt(0), 0) % 13 : i}` }, icon(c[1])); };
/** Маленький салют после записи, только в дофаминовом оформлении. */
function cheer() {
  if (look() !== 'dopa' || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const box = h('div', { class: 'cheer', 'aria-hidden': 'true' }, Array.from({ length: 26 }, (_, i) => h('i', { style: `--x:${Math.round(Math.random() * 300 - 150)}px;--y:${Math.round(-120 - Math.random() * 320)}px;--r:${Math.round(Math.random() * 720)}deg;` , class: `c${i % 12} f${i % 4}` })));
  document.body.append(box); setTimeout(() => box.remove(), 1100);
}

function viewAdd() {
  const work = f.kind === IN, date = f.date || today();
  const field = (k, label, unit) => h('button', { class: 'field' + (f.field === k ? ' on' : ''), 'aria-label': label, onclick: () => { f.field = k; render(); } },
    h('span', {}, label), h('b', { class: 'num' + (f[k] ? '' : ' empty') }, (f[k] || '0') + unit));
  const rate = num(f.hours) && num(f.amount) ? money(Math.round(num(f.amount) / num(f.hours) * 100) / 100) + '/ч' : '';
  const subs = !work && f.tile !== null && CATS[f.tile][2].length > 1 ? CATS[f.tile][2] : [];
  const dateInput = h('input', { type: 'date', value: date, max: today(), 'aria-label': 'Дата', onchange: e => { f.date = e.target.value || null; render(); }, onclick: e => { try { e.target.showPicker(); } catch { /* откроется сам */ } } });
  return [
    h('div', { class: 'top' },
      h('div', { class: 'seg' }, [[OUT, 'Расход'], [IN, 'Работа']].map(([k, l]) => h('button', { pressed: f.kind === k, onclick: () => { f.kind = k; f.field = 'amount'; if (f.who === COMMON) f.who = conf.who; render(); } }, l))),
      h('button', { class: 'who', 'aria-label': 'Кто: ' + f.who, onclick: () => { f.who = people[(people.indexOf(f.who) + 1) % people.length]; f.job = null; render(); } }, f.who)),
    h('div', { class: 'fields' + (work ? ' two' : '') }, work && field('hours', 'Часы', ' ч'), field('amount', work ? 'Заработок' + (rate ? ', ' + rate : '') : 'Сумма', ' €')),
    work
      ? h('div', { class: 'jobs' }, jobList(f.who).map(j => h('button', { class: 'chip', pressed: f.job === j, onclick: () => pickJob(j) }, j)), f.newJob
        ? h('form', { class: 'newjob', onsubmit: addJob }, h('input', { name: 'job', maxlength: 60, placeholder: 'Как называется работа?', 'aria-label': 'Название работы', autocomplete: 'off', enterkeyhint: 'done' }), h('button', { class: 'chip', 'aria-label': 'Добавить работу' }, icon('check')))
        : h('button', { class: 'chip', onclick: () => { f.newJob = true; render(); $('.newjob input').focus(); } }, icon('plus'), 'Новая работа'))
      : h('div', { class: 'grid' }, CATS.map((c, i) => h('button', { class: `tile c${i}`, pressed: f.tile === i, onclick: () => { f.tile = i; f.sub = 0; render(); $('.tile[aria-pressed=true]').classList.add('pop'); } }, art(c), c[0]))),
    h('div', { class: 'row' },
      subs.map((s, i) => h('button', { class: 'chip', pressed: f.sub === i, onclick: () => { f.sub = i; render(); } }, s[0])),
      h('label', { class: 'chip date' }, icon('calendar'), dayName(date), dateInput),
      !f.noteOpen && h('button', { class: 'chip', onclick: () => { f.noteOpen = true; render(); $('.note').focus(); } }, icon('pencil'), 'Заметка'),
      f.id && h('button', { class: 'chip', onclick: remove }, icon('trash-2'), 'Удалить')),
    f.noteOpen && h('input', { class: 'note', value: f.note, maxlength: 300, placeholder: 'Заметка', 'aria-label': 'Заметка', oninput: e => { f.note = e.target.value; } }),
    h('div', { class: 'pad num' },
      '123456789,0'.split('').map(k => h('button', { onclick: () => press(k), style: k === '0' ? 'grid-column:2/4' : '' }, k)),
      h('button', { class: 'del', 'aria-label': 'Стереть', onclick: () => press('<') }, icon('delete')),
      h('button', { class: 'save', onclick: save }, work && f.field === 'hours' && f.hours && !f.amount ? 'Дальше' : 'Сохранить')),
  ];
}

/* ---------- журнал ---------- */
function syncCard() {
  const n = Object.keys(pending).length;
  const msg = !conf.key ? 'Таблица не подключена. Записи хранятся только в этом телефоне. Подключить' : syncError ? `${syncError}${n ? ` Ждут отправки: ${n}.` : ''}` : '';
  return msg && h('button', { class: 'sync', onclick: () => { if (conf.key) { toast('Пробую ещё раз'); sync(); } else { tab = 'setup'; render(); } } }, msg);
}
const gear = () => h('button', { class: 'gear', 'aria-label': 'Настройки', onclick: () => { tab = 'setup'; render(); } }, icon('settings'));
let logMax = 100;
function viewLog() {
  const days = new Map(), twice = doubles(entries), order = e => (e.id.startsWith('old-') ? e.date.slice(0, 7) : e.date + e.id), all = entries.filter(e => e.kind !== DEBT).sort((a, b) => order(a) < order(b) ? 1 : -1);
  for (const e of all.slice(0, logMax)) { const k = e.id.startsWith('old-') ? 'm' + e.date.slice(0, 7) : 'd' + e.date; (days.get(k) || days.set(k, []).get(k)).push(e); }
  return [h('div', { class: 'head' }, h('h1', {}, 'Записи'), gear()), syncCard(), checkCard(true), debtCard(),
    !days.size && h('p', { class: 'empty-state' }, 'Пока пусто. Первая запись появится здесь.'),
    [...days].map(([k, list]) => {
      const spent = sum(list, e => e.kind === OUT ? e.amount : 0), d = k.slice(1);
      return [h('h2', {}, k[0] === 'm' ? cap(monthName(d)) + ', за весь месяц' : dayName(d), spent ? h('span', { class: 'num' }, '−' + money(spent)) : ''),
        h('div', { class: 'card' }, list.map(e => { const c = CATS.find(x => x[0] === e.detail.split(SEP)[0]) || CATS.find(x => x[2].some(y => y[1] === e.cat)) || CATS[11]; return h('button', { class: 'it', onclick: () => edit(e) },
          e.kind === IN ? art(['', 'briefcase'], e.cat) : art(c),
          h('span', {}, title(e), h('small', {}, [e.who, e.hours && hrs(e.hours), k[0] === 'd' && e.note, e.kind === IN && e.detail, twice.has(e.id) && 'похоже на повтор', pending[e.id] && conf.key && 'ещё не в таблице'].filter(Boolean).join(', '))),
          h('b', { class: 'num' + (e.kind === IN ? ' plus' : '') }, (e.kind === IN ? '+' : '−') + money(e.amount))); }))];
    }),
    all.length > logMax && h('button', { class: 'big soft', onclick: () => { logMax += 200; render(); } }, 'Показать ещё')];
}

/* ---------- рабочие долги: траты на проекты, которые вернут. В суммы и анализ не входят ---------- */
const BACK = 'вернули', debts = () => entries.filter(e => e.kind === DEBT), owed = list => Math.round(sum(list.filter(e => e.detail !== BACK), e => e.amount) * 100) / 100;
let debt = { job: '', amount: '', note: '' };
const debtCard = () => h('button', { class: 'sync debt', onclick: () => { tab = 'debt'; render(); } }, h('span', {}, 'Рабочие долги', h('small', {}, 'в семейные траты не входят')), h('b', { class: 'num' }, money(owed(debts()))));
function addDebt(e) {
  e.preventDefault();
  const cat = cleanName(debt.job), v = debt.amount.replace(/\s/g, '').replace('.', ',');
  if (!cat) return toast('Напиши, кто вернёт или что за проект');
  if (!/^\d{1,6}(,\d{1,2})?$/.test(v) || !num(v)) return toast('Введи сумму цифрами');
  put({ id: newId(), date: today(), kind: DEBT, who: conf.who, cat, detail: '', amount: num(v), hours: 0, note: debt.note.trim() });
  debt = { job: '', amount: '', note: '' }; render(); toast(`Записано в долги: ${cat}, ${money(num(v))}`);
}
function viewDebt() {
  const list = debts().sort((a, b) => a.date + a.id < b.date + b.id ? 1 : -1), field = (k, label, more) => h('input', { name: k, value: debt[k], placeholder: label, 'aria-label': label, autocomplete: 'off', oninput: e => { debt[k] = e.target.value; }, ...more });
  const part = (name, back) => { const l = list.filter(e => (e.detail === BACK) === back); return l.length > 0 && [h('h2', {}, name, h('span', { class: 'num' }, money(sum(l, e => e.amount)))), h('div', { class: 'card' }, l.map(row))]; };
  const row = e => h('div', { class: 'it' },
    h('span', {}, e.cat, h('small', { class: 'wrap' }, [dayName(e.date), e.who, e.note, pending[e.id] && conf.key && 'ещё не в таблице'].filter(Boolean).join(', '))),
    h('b', { class: 'num' }, money(e.amount)),
    h('button', { class: 'chip', pressed: e.detail === BACK, 'aria-label': `Вернули: ${e.cat}, ${money(e.amount)}`, onclick: () => { put({ ...e, detail: e.detail === BACK ? '' : BACK }); render(); } }, icon('check')),
    h('button', { class: 'chip', 'aria-label': `Удалить: ${e.cat}, ${money(e.amount)}`, onclick: () => { put({ id: e.id, deleted: true }); render(); toast('Удалено: ' + e.cat, 'Вернуть', () => { put(e); render(); }); } }, icon('trash-2')));
  return [h('div', { class: 'month' }, h('button', { 'aria-label': 'Назад', onclick: () => { tab = 'log'; render(); } }, icon('chevron-left')), h('h1', {}, 'Рабочие долги'), h('span')), syncCard(),
    h('p', { class: 'hint' }, 'Купили что-то для работы, и это вернут. Здесь только заметки: в траты, заработок, анализ и сверку они не входят. Когда вернули, нажмите галочку.'),
    h('form', { class: 'debtform', onsubmit: addDebt }, field('job', 'Проект или кто вернёт', { maxlength: 60 }), field('amount', 'Сумма, €', { inputmode: 'decimal' }), field('note', 'Что купили', { maxlength: 300 }), h('button', { class: 'chip' }, 'Добавить')),
    part('Ещё должны', false), part('Вернули', true), !list.length && h('p', { class: 'empty-state' }, 'Долгов нет.')];
}

/* ---------- месяц ---------- */
const people3 = () => h('div', { class: 'seg' }, ['', ...people].map(p => h('button', { pressed: filter === p, onclick: () => { filter = p; render(); } }, p || 'Вместе')));
const bars = (rows, max, sign) => rows.map(([n, v, sub]) => h('div', { class: 'bar' }, h('p', {}, h('span', {}, n, sub && h('small', {}, sub)), h('b', { class: 'num' }, euro(v, sign))), h('i', { style: `width:${max ? v / max * 100 : 0}%` })));
function viewSum() {
  const list = entries.filter(e => monthOf(e.date) === month && (!filter || e.who === filter));
  const fixed = filter ? [] : fixedFor(entries, base, month), group = (k, name) => { const m = new Map(); for (const e of list) if (e.kind === k) { const g = m.get(name(e)) || { a: 0, h: 0 }; g.a += e.amount; g.h += e.hours; m.set(name(e), g); } return m; };
  const catMap = group(OUT, e => e.cat === 'квартира' ? fixedName(e.detail.split(SEP).pop()) : e.detail.split(SEP)[0] || groupOf(e.cat));
  for (const [name, v] of fixed) { const k = fixedName(name), g = catMap.get(k) || { a: 0 }; g.a += v; g.auto = true; catMap.set(k, g); }
  const cats = [...catMap].sort((a, b) => b[1].a - a[1].a), jobs = [...group(IN, e => e.cat)].sort((a, b) => b[1].a - a[1].a);
  const out = sum(cats, c => c[1].a), inc = sum(jobs, j => j[1].a), common = filter ? sum(entries.filter(e => e.kind === OUT && e.who === COMMON && monthOf(e.date) === month), e => e.amount) : 0;
  const off = (base.partial || []).includes(month);
  return [syncCard(), people3(),
    h('div', { class: 'month' },
      h('button', { 'aria-label': 'Предыдущий месяц', onclick: () => { month = shift(month, -1); render(); } }, icon('chevron-left')),
      h('h1', {}, cap(monthName(month)) + ' ' + month.slice(0, 4)),
      h('button', { 'aria-label': 'Следующий месяц', disabled: month >= monthOf(today()), onclick: () => { month = shift(month, 1); render(); } }, icon('chevron-right'))),
    h('div', { class: 'card sum num' },
      h('div', {}, 'Заработано', h('b', {}, money(inc))), h('div', {}, 'Потрачено', h('b', {}, money(out))),
      !filter && h('div', {}, inc >= out ? 'Осталось' : 'Из запаса', h('b', {}, money(Math.abs(inc - out))))),
    common > 0 && h('p', { class: 'hint' }, `Общие траты за этот месяц, ${euro(common)}, видны в «Вместе»: в таблице не записано, кто платил.`),
    !filter && conf.key && h('button', { class: 'switch', role: 'switch', 'aria-checked': String(!off), onclick: async () => { if (!await sync({ op: 'partial', month, on: !off })) toast(syncError || 'Нет связи'); } },
      h('span', {}, 'Траты записаны полностью', h('small', {}, off ? 'Нет: в среднее этот месяц не входит' : 'Да: месяц входит в среднее')), h('i')),
    !filter && month === monthOf(today()) && checkCard(),
    !cats.length && !jobs.length && h('p', { class: 'empty-state' }, 'В этом месяце записей нет.'),
    cats.length > 0 && [h('h2', {}, 'На что ушло'), h('div', { class: 'card' }, bars(cats.map(([n, g]) => [n, g.a, Math.round(g.a / out * 100) + '%' + (g.auto ? ', с листа «валенсия»' : '')]), cats[0][1].a))],
    jobs.length > 0 && [h('h2', {}, 'Работа'), h('div', { class: 'card' }, jobs.map(([n, g]) => h('div', { class: 'it' },
      h('span', {}, n, h('small', {}, g.h && g.a ? `${hrs(g.h)}, ${money(Math.round(g.a / g.h * 100) / 100)} в час` : g.h ? hrs(g.h) + ', оплаты пока нет' : 'часы не указаны')), h('b', { class: 'num' }, money(g.a)))))]];
}

/* ---------- сверка денег: ловит забытые траты ---------- */
let real = '', rent = null, checked = false;
const openCheck = async () => { real = ''; rent = null; checked = false; tab = 'check'; render(); await sync(); if (tab === 'check' && !checked && !real && !document.activeElement?.closest('.newjob')) render(); };
/** onlyLate: напоминание, видно только если после сверки прошла неделя. */
function checkCard(onlyLate) {
  if (!conf.key) return null;
  const c = base.check, ago = c ? dayNo(today()) - dayNo(c.date) : 0;
  if (onlyLate) return ago >= 7 && h('button', { class: 'sync', onclick: openCheck }, `Деньги не сверяли ${ago} ${plural(ago, 'день', 'дня', 'дней')}. Проверить, не забыли ли что-то`);
  return h('button', { class: 'switch', onclick: openCheck }, h('span', {}, 'Сверить деньги', h('small', {}, c ? `Последний раз: ${dayName(c.date).toLowerCase()}, было ${money(c.total)}` : 'Найдёт траты, которые забыли записать')), icon('chevron-right'));
}
function viewCheck() {
  const c = base.check, back = () => { tab = 'sum'; month = monthOf(today()); render(); };
  const fixed = c ? fixedSince(entries, base, today()) : 0, paid = rent ?? (!!c && monthOf(c.date) !== monthOf(today()));
  const gap = c ? Math.round((expected(entries, c) - (paid ? fixed : 0) - num(real)) * 100) / 100 : 0;
  const finish = async (say, lost) => {
    const op = { op: 'check', total: num(real), date: today() };
    // Недостача записывается до сверки, чтобы в следующий раз не вычлась снова
    const e = lost && { id: newId(), date: today(), kind: OUT, who: COMMON, cat: 'другое', detail: 'Прочее' + SEP + 'не записано', amount: lost, hours: 0, note: 'разница при сверке' };
    if (!await sync({ ...op, ts: Date.now() + 1 })) return toast(syncError || 'Нет связи');
    if (e) put(e);
    toast(say); back();
  };
  const form = h('form', { class: 'newjob check', onsubmit: e => {
    e.preventDefault();
    const v = e.target.elements.real.value.replace(/\s/g, '').replace('.', ',');
    if (!/^\d{1,7}(,\d{1,2})?$/.test(v)) return toast('Введи сумму цифрами');
    real = v; if (!base.check) return finish('Готово. Через неделю сверим');
    checked = true; render();
  } }, h('input', { name: 'real', inputmode: 'decimal', value: real, placeholder: 'Сколько всего, €', 'aria-label': 'Сколько денег сейчас', autocomplete: 'off', oninput: e => { real = e.target.value; } }), h('button', { class: 'chip' }, c ? 'Сравнить' : 'Запомнить'));
  return [h('div', { class: 'month' }, h('button', { 'aria-label': 'Назад', onclick: back }, icon('chevron-left')), h('h1', {}, 'Сверка'), h('span')), syncCard(),
    h('p', { class: 'hint' }, 'Сложите все деньги, что есть у вас двоих: карты, наличные, накопления. Каждый раз считайте одно и то же. Перед этим пусть оба откроют приложение, чтобы записи дошли.'),
    form,
    checked && [
      h('div', { class: 'card sum num' }, h('div', {}, 'По записям', h('b', {}, money(Math.round((gap + num(real)) * 100) / 100))), h('div', {}, 'На самом деле', h('b', {}, money(num(real)))),
        h('div', {}, gap >= 1 ? 'Не хватает' : gap <= -1 ? 'Лишние' : 'Разница', h('b', {}, money(Math.abs(gap))))),
      fixed > 0 && h('button', { class: 'switch', role: 'switch', 'aria-checked': String(paid), onclick: () => { rent = !paid; render(); } }, h('span', {}, 'Аренда и связь уже оплачены', h('small', {}, `${money(fixed)}, отдельно не записаны`)), h('i')),
      h('p', { class: 'hint' }, gap >= 1 ? 'Скорее всего, забыли трату. Или работа записана, а деньги за неё ещё не пришли: тогда прибавьте их к сумме.' : gap <= -1 ? 'Денег больше, чем по записям. Скорее всего, забыли записать доход.' : 'Всё сошлось, ничего не забыли.'),
      Math.abs(gap) >= 1 && h('button', { class: 'big wide', onclick: () => { f = blank(gap > 0 ? OUT : IN); tab = 'add'; render(); } }, 'Вспомнили, записать'),
      gap >= 1 ? h('button', { class: 'big soft', onclick: () => finish('Записано как «не записано»', gap) }, `Не вспомнили, записать ${money(gap)}`)
        : h('button', { class: 'big wide' + (gap <= -1 ? ' soft' : ''), onclick: () => finish('Сверено') }, gap <= -1 ? 'Не вспомнили, считать отсюда' : 'Готово')]];
}

/* ---------- анализ ---------- */
let picked = '', who = '', job = '';
const TIPS = { more: ['Брать больше', 'arrow-up-right'], less: ['Брать меньше', 'arrow-down-right'] };
const perHour = n => n.toLocaleString('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' €/ч';
function monthChart(months) {
  const view = months.slice(-8), top = Math.max(1, ...view.map(x => Math.max(x.in, x.out))), sel = view.find(x => x.m === picked) || view.at(-1), cur = monthOf(today());
  const col = (x, k) => h('i', { class: k + (k === 'out' && x.partial ? ' part' : ''), style: `height:${x[k] / top * 100}%` });
  return h('div', { class: 'card pad16' },
    h('div', { class: 'legend' }, h('span', {}, h('i', { class: 'in' }), 'заработали'), h('span', {}, h('i', { class: 'out' }), 'потратили'), h('span', { class: 'top num' }, euro(top))),
    h('div', { class: 'chart' }, view.map(x => h('button', { pressed: x === sel, 'aria-label': `${monthName(x.m)}: заработали ${euro(x.in)}, потратили ${euro(x.out)}`, onclick: () => { picked = x.m; render(); } },
      h('span', { class: 'cols' }, col(x, 'in'), col(x, 'out')), h('small', {}, monthName(x.m).slice(0, 3))))),
    h('div', { class: 'picked num' }, h('b', {}, cap(monthName(sel.m)) + (sel.m === cur ? ', ещё идёт' : '')),
      h('p', {}, h('span', {}, 'Заработали'), euro(sel.in)), h('p', {}, h('span', {}, 'Потратили' + (sel.partial ? ', внесено не всё' : '')), euro(sel.out)),
      !sel.partial && h('p', {}, h('span', {}, sel.in >= sel.out ? 'Осталось' : 'Из запаса'), euro(Math.abs(sel.in - sel.out)))),
    h('button', { class: 'chip', onclick: () => { month = sel.m; tab = 'sum'; render(); } }, icon('calendar-days'), 'Открыть месяц'));
}
/* Прошлые годы: рубли из старых таблиц, с евро не смешиваются */
let period = 0, pastM = '';
const periods = () => (base.past || []).length > 0 && h('div', { class: 'row periods' }, [[0, 'Сейчас, €'], ...base.past.map(p => [p.year, (String(p.year) === today().slice(0, 4) ? 'Начало ' : '') + p.year + ', ₽'])]
  .map(([y, l]) => h('button', { class: 'chip', pressed: period === y, onclick: () => { period = y; pastM = ''; shown = ''; render(); } }, l)));
function viewPast(p) {
  const n = p.months.length, total = sum(p.months, x => x.out), avg = n ? total / n : 0, top = Math.max(1, ...p.months.map(x => x.out)), k = p.months.findIndex(x => x.m === pastM), rub = v => euro(v, '₽');
  const cats = p.cats.map(([c, v]) => [cap(c), k < 0 ? sum(v, x => x) / n : v[k]]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]), base1 = sum(cats, x => x[1]) || 1;
  const jobs = p.jobs.map(([name, s, hours]) => ({ name, s, hours, rate: hours ? s / hours : 0 })).sort((a, b) => b.s - a.s), hours = sum(jobs, x => x.hours), topJob = Math.max(1, ...jobs.map(x => x.s));
  const span = n ? monthName(p.months[0].m) + (n > 1 ? ' – ' + monthName(p.months[n - 1].m) : '') + ' ' + p.year : '';
  return [syncCard(), h('h1', {}, 'Анализ'), periods(),
    n > 0 && [h('section', { class: 'hero' }, h('p', {}, 'Тратили в среднем за месяц'), h('strong', { class: 'num' }, rub(avg)), h('small', {}, span)),
      h('div', { class: 'pair num' }, h('div', {}, 'Заработок в месяц', h('b', {}, p.avg ? rub(p.avg) : '–')), h('div', {}, 'Потратили всего', h('b', {}, rub(total)))),
      h('h2', {}, 'Траты по месяцам'), h('div', { class: 'card pad16' },
        h('div', { class: 'legend' }, h('span', {}, h('i', { class: 'line' }), 'среднее'), h('span', { class: 'top num' }, rub(top))),
        h('div', { class: 'chart one' }, h('u', { class: 'avg', style: `--a:${avg / top}` }), p.months.map((x, i) => h('button', { pressed: i === k, 'aria-label': `${monthName(x.m)}: потратили ${rub(x.out)}`, onclick: () => { pastM = i === k ? '' : x.m; render(); } },
          h('span', { class: 'cols' }, h('i', { class: 'out', style: `height:${x.out / top * 100}%` })), h('small', {}, monthName(x.m).slice(0, 3))))),
        k < 0 ? h('p', { class: 'hint in-card' }, 'Нажми на месяц, чтобы увидеть, на что ушли деньги.')
          : h('div', { class: 'picked num' }, h('b', {}, cap(monthName(pastM))), h('p', {}, h('span', {}, 'Потратили'), rub(p.months[k].out)), h('p', {}, h('span', {}, p.months[k].out >= avg ? 'Больше среднего на' : 'Меньше среднего на'), rub(Math.abs(p.months[k].out - avg))))),
      cats.length > 0 && [h('h2', {}, k < 0 ? 'Куда уходило в среднем за месяц' : 'Куда ушло: ' + monthName(pastM)), h('div', { class: 'card' }, bars(cats.map(([c, v]) => [c, v, Math.round(v / base1 * 100) + '%']), cats[0][1], '₽'))]],
    jobs.length > 0 && [h('h2', {}, 'Работы'), h('div', { class: 'card rates' },
      h('div', { class: 'big-rate' }, h('b', { class: 'num' }, rub(p.total)), h('small', {}, `за ${hrs(Math.round(hours))}` + (hours ? `, в среднем ${rub(p.total / hours)} в час` : ''))),
      jobs.map(x => h('div', { class: 'bar rate' }, h('p', {}, h('span', {}, x.name), h('b', { class: 'num' }, rub(x.s))), h('span', { class: 'track' }, h('i', { style: `width:${x.s / topJob * 100}%` })), h('small', {}, x.hours ? `${hrs(x.hours)}, ${rub(x.rate)} в час` : 'часы не указаны')))),
      h('p', { class: 'hint' }, 'Заработок за этот год записан в таблице общей суммой, поэтому по месяцам его нет.')]];
}
/** Приложение открыто без личной ссылки: показать, что делать, а не пустой экран. */
const connect = name => [h('h1', {}, name), h('div', { class: 'card pad16 connect' }, h('b', {}, 'Таблица не подключена'),
  h('p', {}, 'Поэтому здесь пусто. Открой свою личную ссылку или вставь её в настройках, и все записи появятся.'), h('button', { class: 'big wide', onclick: () => { tab = 'setup'; render(); } }, 'Подключить'))];
function viewStats() {
  const old = (base.past || []).find(p => p.year === period);
  if (old) return viewPast(old);
  const a = analyse(entries, base, today());
  if (!a.enough) return [syncCard(), h('h1', {}, 'Анализ'), periods(), h('p', { class: 'empty-state' }, 'Нужны хотя бы одна трата и одна работа. Потом здесь появятся средние суммы и цена часа.')];
  if (!people.includes(who)) who = conf.who;
  const j = jobStats(entries, who), plus = a.diff >= 0, topRate = Math.max(...j.jobs.map(x => x.rate), 1), cats = new Map();
  for (const [c, v] of a.cats) { const k = c === 'связь' ? fixedName(c) : groupOf(c); cats.set(k, (cats.get(k) || 0) + v); }
  for (const [name, v] of a.fixedBy) cats.set(fixedName(name), (cats.get(fixedName(name)) || 0) + v);
  const catRows = [...cats].sort((x, y) => y[1] - x[1]), life = a.avgOut ? a.savings / a.avgOut : 0, left = plus ? 0 : a.savings / -a.diff;
  const skipped = a.months.filter(x => x.partial).map(x => monthName(x.m));
  const months = n => { const r = Math.floor(n); return r + ' ' + plural(r, 'месяц', 'месяца', 'месяцев'); };
  return [syncCard(), h('h1', {}, 'Анализ'), periods(),
    h('section', { class: 'hero ' + (plus ? 'good' : 'bad') }, h('p', {}, plus ? 'Зарабатываете больше, чем тратите' : 'Тратите больше, чем зарабатываете'),
      h('strong', { class: 'num' }, (plus ? '+' : '−') + euro(Math.abs(a.diff))), h('small', {}, 'в среднем за месяц, ' + today().slice(0, 4))),
    h('div', { class: 'pair num' }, h('div', {}, 'Заработок в месяц', h('b', {}, euro(a.avgIn))), h('div', {}, 'Траты в месяц', h('b', {}, euro(a.avgOut)))),
    skipped.length > 0 && h('p', { class: 'hint' }, `Траты за ${skipped.join(', ')} внесены не полностью и в среднее не входят.`),
    h('h2', {}, 'По месяцам'), monthChart(a.months),
    h('h2', {}, 'Сколько стоит час'),
    h('div', { class: 'seg' }, people.map(p => h('button', { pressed: who === p, onclick: () => { who = p; render(); } }, p))),
    j.jobs.length ? h('div', { class: 'card rates' },
      h('div', { class: 'big-rate' }, h('b', { class: 'num' }, perHour(j.rate)), h('small', {}, `в среднем: ${euro(j.total)} за ${hrs(Math.round(j.hours))}`)),
      j.jobs.map(x => h('button', { class: 'bar rate ' + x.tip, onclick: () => { job = x.name; tab = 'job'; render(); } },
        h('p', {}, h('span', {}, x.name), h('b', { class: 'num' }, x.hours ? perHour(x.rate) : euro(x.sum))),
        h('span', { class: 'track' }, h('i', { style: `width:${x.rate / topRate * 100}%` }), h('u', { style: `left:${j.rate / topRate * 100}%` })),
        h('small', {}, TIPS[x.tip] ? h('em', {}, icon(TIPS[x.tip][1]), TIPS[x.tip][0]) : '', x.hours ? `${hrs(x.hours)}, ${euro(x.sum)}${x.hours < 10 ? ', для совета мало часов' : ''}` : 'часы не указаны'))),
      h('p', { class: 'hint in-card' }, 'Черта на полосе показывает среднюю цену часа. Нажми на работу, чтобы переименовать её или объединить с другой.')) : h('p', { class: 'empty-state' }, 'Работы пока не записаны.'),
    h('h2', {}, 'Сколько нужно работать'),
    h('div', { class: 'card sum num' }, h('div', {}, 'Чтобы покрыть месяц', h('b', {}, hrs(Math.round(a.needHours)))), h('div', {}, 'Работаете вдвоём', h('b', {}, hrs(Math.round(a.avgHours)))), h('div', {}, 'Общая цена часа', h('b', {}, perHour(a.rate)))),
    a.savings > 0 && [h('h2', {}, 'Запас'), h('div', { class: 'card sum num' }, h('div', {}, 'Сейчас', h('b', {}, euro(a.savings))), h('div', {}, 'Хватит совсем без работы', h('b', {}, months(life))), !plus && h('div', {}, 'Хватит, если всё как сейчас', h('b', {}, months(left)))),
      h('p', { class: 'hint' }, `При доходе, который меняется от месяца к месяцу, советуют держать запас на 3–6 месяцев трат. Для вас это ${euro(a.avgOut * 3)} – ${euro(a.avgOut * 6)}.`)],
    h('h2', {}, 'Куда уходит в среднем за месяц'), h('div', { class: 'card' }, bars(catRows.map(([n, v]) => [n, v, Math.round(v / a.avgOut * 100) + '%']), catRows[0][1])),
    h('details', { class: 'card table' }, h('summary', {}, 'Все месяцы таблицей'), h('table', { class: 'num' }, h('tr', {}, ['', 'Доход', 'Траты', 'Часы'].map(t => h('th', {}, t))), [...a.months].reverse().map(x => h('tr', {}, h('td', {}, cap(monthName(x.m)) + (x.partial ? '*' : '')), h('td', {}, euro(x.in)), h('td', {}, euro(x.out)), h('td', {}, Math.round(x.hours))))), skipped.length > 0 && h('p', { class: 'hint in-card' }, '* траты внесены не полностью'))];
}

/* ---------- одна работа: переименовать или объединить ---------- */
let mergeTo = '';
function viewJob() {
  const s = jobStats(entries, who), x = s.jobs.find(j => j.name === job);
  if (!x) { tab = 'stats'; return viewStats(); }
  const back = () => { mergeTo = ''; tab = 'stats'; render(); };
  const go = async to => {
    if (!conf.key) return toast('Сначала подключи таблицу');
    if (!await sync({ op: 'rename', who, from: job, to })) return toast(syncError || 'Нет связи. Попробуй позже.');
    toast(mergeTo ? `Объединено в «${to}»` : `Теперь это «${to}»`); job = to; back();
  };
  const others = s.jobs.map(j => j.name).concat(projects[who] || []).filter((n, i, all) => n !== job && all.indexOf(n) === i);
  return [h('div', { class: 'month' }, h('button', { 'aria-label': 'Назад', onclick: back }, icon('chevron-left')), h('h1', {}, job), h('span')),
    h('div', { class: 'card sum num' }, h('div', {}, 'Заработано', h('b', {}, money(Math.round(x.sum * 100) / 100))), h('div', {}, 'Отработано', h('b', {}, hrs(x.hours))), h('div', {}, 'Цена часа', h('b', {}, x.hours ? perHour(x.rate) : '–'))),
    h('h2', {}, 'Другое название'),
    h('form', { class: 'newjob', onsubmit: e => { e.preventDefault(); const n = cleanName(e.target.elements.job.value), same = others.find(o => o.toLowerCase() === n.toLowerCase()); if (!n || n === job) return toast('Напиши новое название'); if (same) { mergeTo = same; return render(); } go(n); } },
      h('input', { name: 'job', value: job, maxlength: 60, 'aria-label': 'Новое название', autocomplete: 'off', enterkeyhint: 'done' }), h('button', { class: 'chip' }, 'Сохранить')),
    others.length > 0 && [h('h2', {}, 'Объединить с другой работой'),
      mergeTo ? h('div', { class: 'card pad16' }, h('p', {}, `Все записи «${job}» перейдут в «${mergeTo}». Разъединить их одной кнопкой не получится.`),
        h('div', { class: 'row two' }, h('button', { class: 'big', onclick: () => go(mergeTo) }, 'Объединить'), h('button', { class: 'big soft', onclick: () => { mergeTo = ''; render(); } }, 'Не надо')))
        : h('div', { class: 'wrap' }, others.map(o => h('button', { class: 'chip', onclick: () => { mergeTo = o; render(); } }, icon('merge'), o)))]];
}

/* ---------- настройки ---------- */
function viewSetup() {
  const pick = (k, v) => () => { conf[k] = v; store('conf', conf); if (k === 'who') f = blank(); render(); };
  return [h('div', { class: 'month' }, h('button', { 'aria-label': 'Назад', onclick: () => { tab = 'log'; render(); } }, icon('chevron-left')), h('h1', {}, 'Настройки'), h('span')),
    h('h2', {}, 'Оформление'),
    h('div', { class: 'looks' }, [['min', 'Билет и чек'], ['dopa', 'Дофамин']].map(([k, l]) => h('button', { class: 'look ' + k, pressed: look() === k, onclick: pick('look', k) }, h('span', {}, h('i'), h('i'), h('i')), l))),
    h('h2', {}, 'Чей это телефон'),
    h('div', { class: 'seg' }, people.map(p => h('button', { pressed: conf.who === p, onclick: pick('who', p) }, p))),
    h('h2', {}, 'Таблица'),
    h('p', { class: 'hint', id: 'state' }, state()),
    h('form', { class: 'newjob', onsubmit: async e => {
      e.preventDefault();
      const c = readLink(e.target.elements.link.value);
      if (!c) return toast('Это не ссылка из таблицы. Скопируй её целиком.');
      conf = { ...conf, ...c, who: people.includes(c.who) ? c.who : conf.who }; store('conf', conf); f = blank();
      toast('Подключаю…');
      toast(await sync() ? 'Таблица подключена' : syncError); if (tab === 'setup') render();
    } }, h('input', { name: 'link', type: 'password', placeholder: conf.key ? 'Новая ссылка' : 'Ссылка из таблицы', 'aria-label': 'Ссылка из таблицы', autocomplete: 'off' }), h('button', { class: 'chip' }, 'Подключить'))];
}

/* ---------- показ ---------- */
const VIEWS = { add: viewAdd, log: viewLog, sum: viewSum, stats: viewStats, sheets: viewSheets, job: viewJob, check: viewCheck, debt: viewDebt, setup: viewSetup };
const BAR = { min: { '': '#D9DEDC' }, dopa: { add: '#2F4BFF', log: '#FF5FAE', sum: '#FF7A1A', stats: '#B98AFF', sheets: '#43E08D', setup: '#FFD21F' } }, HOME = { job: 'stats', check: 'sum', debt: 'log' };
let shown;
function render() {
  const root = document.documentElement.dataset, page = HOME[tab] || tab;
  root.look = look(); root.tab = page;
  for (const m of document.querySelectorAll('meta[name=theme-color]')) m.content = m.media.includes('dark') ? (look() === 'dopa' ? '#1B0B33' : '#0E100F') : BAR[look()][page] || BAR[look()][''];
  const v = $('#view'), keep = shown === tab ? [v.scrollTop, $('.jobs')?.scrollTop, $('.row')?.scrollLeft] : [0, 0, 0];
  shown = tab;
  v.className = tab === 'add' ? 'add' + (f.kind === IN ? ' in' : '') : '';
  const lost = !conf.key && !entries.length && { log: 'Записи', sum: 'Месяц', stats: 'Анализ', sheets: 'Таблицы' }[tab];
  v.replaceChildren(...(lost ? connect(lost) : VIEWS[tab]()).flat(4).filter(Boolean));
  v.scrollTop = keep[0]; if ($('.jobs')) $('.jobs').scrollTop = keep[1]; if ($('.row')) $('.row').scrollLeft = keep[2];
  $('#nav').replaceChildren(...[['add', 'plus', 'Добавить'], ['log', 'list', 'Записи'], ['sum', 'calendar-days', 'Месяц'], ['stats', 'chart-no-axes-column', 'Анализ'], ['sheets', 'sheet', 'Таблицы']].map(([t, i, l]) =>
    h('button', { 'aria-current': (tab === t || t === 'stats' && tab === 'job' || t === 'log' && ['setup', 'debt'].includes(tab) || t === 'sum' && tab === 'check') && 'page', onclick: () => { if (f.id) f = blank(); mergeTo = ''; if (t === 'sheets') { sheet = ''; pick = {}; shown = ''; } tab = t; render(); if (t !== 'add') sync(); } }, icon(i), l)));
}
$('#view').addEventListener('pointerdown', () => $('#toast').classList.remove('show'));
render(); sync();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
navigator.storage?.persist?.(); // просим телефон не стирать записи, которые ещё не ушли
