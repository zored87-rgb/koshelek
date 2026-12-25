'use strict';
/* Все листы таблицы в приложении. Скрипт отдаёт листы как есть (base.sheets), здесь они разбираются и рисуются. */
const cell = v => String(v ?? '').trim(), isNum = v => typeof v === 'number' && isFinite(v), DATE = /^\d{4}-\d\d-\d\d$/;
const total = a => a.reduce((s, x) => s + x, 0);

/** Лист «расходы»: блоки «траты в месяц 20XX» → { title, year, cur, months, totals, cats: [[имя, [по месяцам]]] } */
function outBlocks(g) {
  const res = [];
  g.forEach((r, i) => {
    const m = /^траты в месяц (20\d\d)\s*(.*)$/i.exec(cell(r[0]));
    if (!m || cell(g[i + 1]?.[0]) !== 'итого') return;
    const cols = r.map((x, c) => c > 2 && MONTHS.includes(cell(x).toLowerCase()) && isNum(g[i + 1][c]) && g[i + 1][c] > 0 ? c : -1).filter(c => c >= 0);
    const cats = []; for (let j = i + 2; g[j] && cell(g[j][0]) && !/^траты в месяц/i.test(cell(g[j][0])); j++) cats.push([cap(cell(g[j][0])), cols.map(c => isNum(g[j][c]) ? g[j][c] : 0)]);
    const abroad = /испания/i.test(m[2]);
    if (cols.length) res.push({ title: m[1] + (abroad ? ', Испания' : ''), cur: abroad ? '€' : '₽', months: cols.map(c => cell(r[c]).toLowerCase()), totals: cols.map(c => g[i + 1][c]), cats: cats.filter(c => c[1].some(Boolean)) });
  });
  return res;
}
/** Лист «доходы»: каждая таблица «проект | доход | часы», где бы она ни стояла. */
function inBlocks(g) {
  const res = [];
  g.forEach((r, i) => r.forEach((x, c) => {
    if (cell(x) !== 'проект' || cell(r[c + 1]) !== 'доход') return;
    const name = cell(g[i - 1]?.[c]), her = c > 0, abroad = /испания/i.test(cell(g[i - 1]?.[0])), jobs = [], b = { title: name, cur: abroad ? '€' : '₽', jobs, sum: 0, rate: 0, avg: 0, family: 0, profs: [] };
    if (abroad) b.title = (/20\d\d/.exec(name) || /20\d\d/.exec(cell(g[i - 1]?.[0])) || [''])[0] + ', ' + people[her ? 1 : 0];
    let j = i + 1; const n = v => isNum(v) ? v : 0;
    for (; g[j] && cell(g[j][c]).indexOf('итого') !== 0 && cell(g[j][c]) !== 'проект'; j++) if (cell(g[j][c])) jobs.push({ name: cell(g[j][c]), sum: n(g[j][c + 1]), hours: n(g[j][c + 2]) });
    b.sum = g[j] && cell(g[j][c]).indexOf('итого') === 0 && n(g[j][c + 1]) || total(jobs.map(x => x.sum));
    if (c === 0) for (let k = i; k < j; k++) {
      const t = cell(g[k][5]).toLowerCase(), v = n(g[k + 1]?.[5]);
      if (t === 'средняя цена часа') b.rate = v;
      if (t === 'средняя зп в месяц') b.avg = v; else if (t.startsWith('средняя зп в месяц')) b.family = v;
      if (t === 'профессия') for (let q = k + 1; g[q] && cell(g[q][5]) && isNum(g[q][6]); q++) b.profs.push({ name: cap(cell(g[q][5])), rate: g[q][6], time: n(g[q][7]), money: n(g[q][8]) });
    }
    const hours = total(jobs.map(x => x.hours)); b.hours = hours; if (!b.rate && hours) b.rate = b.sum / hours;
    if (jobs.length) res.push(b);
  }));
  return res;
}
/** Списки сбоку на листе «расходы»: переезд и гастроли (расходы и доходы рядом). */
function sideBlocks(g) {
  const list = (i, c) => { const a = []; for (let j = i + 1; g[j] && cell(g[j][c]) && isNum(g[j][c + 1]); j++) a.push([cap(cell(g[j][c])), g[j][c + 1]]); return a; };
  let move = null; const tours = [];
  g.forEach((r, i) => r.forEach((x, c) => {
    if (cell(x).toLowerCase() === 'переезд' && isNum(r[c + 1])) move = { sum: r[c + 1], items: list(i, c) };
    if (cell(x).toLowerCase() === 'расходы' && isNum(r[c + 1])) {
      const d = r.findIndex((y, k) => k > c && cell(y).toLowerCase() === 'доходы');
      if (d > 0) tours.push({ title: cap(cell(r.find(y => cell(y))) || 'Гастроли'), out: r[c + 1], in: Number(r[d + 1]) || 0, outs: list(i, c), ins: list(i, d) });
    }
  }));
  return { move, tours };
}
/** Лист «накопления»: даты сверху, строки с долями (≤ 1) открывают группу, под ними счета. */
function savings(g) {
  const cols = (g[0] || []).map((x, c) => DATE.test(cell(x)) ? c : -1).filter(c => c >= 0), top = g.findIndex(r => cell(r[0]).toLowerCase() === 'итого');
  if (!cols.length || top < 0) return null;
  const row = r => cols.map(c => isNum(r[c]) ? r[c] : 0), groups = [], rates = [], checks = [];
  let i = top + 1;
  for (; g[i] && cell(g[i][0]); i++) {
    const v = row(g[i]), n = cell(g[i][0]);
    if (/^курс/i.test(n)) { const x = g[i].slice(1).filter(isNum); if (x.length) rates.push([n, x.at(-1)]); }
    else if (g[i].slice(1).some(isNum) && v.every(x => Math.abs(x) <= 1)) groups.push({ name: n, items: [] });
    else if (v.some(Boolean)) { if (!groups.length) groups.push({ name: 'Другое', items: [] }); groups.at(-1).items.push([n, v]); }
  }
  for (; i < g.length; i++) {
    const m = /^чеки\.\s*(.+)$/i.exec(cell(g[i][0])); if (!m) continue;
    const x = { name: m[1], cur: '₽', put: 0, now: 0, year: null };
    for (let j = i + 1; g[j] && cell(g[j][0]); j++) {
      const t = cell(g[j][0]).toLowerCase(), v = g[j].slice(1).find(isNum); if (v === undefined) continue;
      if (t.startsWith('итого вложил')) { x.put = v; if (t.includes('$')) x.cur = '$'; } else if (t === 'состояние счета') x.now = v; else if (t.startsWith('доходность')) x.year = v;
    }
    if (x.put || x.now) checks.push(x);
  }
  for (const x of groups) x.sums = cols.map((_, k) => total(x.items.map(a => a[1][k])));
  return { dates: cols.map(c => cell(g[0][c])), totals: row(g[top]), groups: groups.filter(x => x.items.length), rates, checks };
}
/** Лист «путешествия»: суммы по годам, потом билеты и гостиницы по поездкам. */
function trips(g) {
  const years = [], res = []; let kind = '', season = null;
  for (const r of g) {
    const n = cell(r[0]), y = /^20\d\d(\.0)?$/.test(n);
    if (!n) { season = null; continue; }
    if (y && isNum(r[1])) { years.push([n.slice(0, 4), r[1]]); continue; }
    if (/^путешествия/i.test(n)) { kind = /гостин/i.test(n) ? 'ночь' : 'км'; season = null; continue; }
    if (!isNum(r[1])) { if (kind) { season = { title: cap(n), kind, items: [] }; res.push(season); } continue; }
    if (!season) { season = { title: 'Отдельно', kind, items: [] }; res.push(season); }
    season.items.push({ name: cap(n), sum: r[1], n: isNum(r[2]) ? r[2] : 0, each: isNum(r[3]) ? r[3] : 0 });
  }
  return { years: years.sort((a, b) => a[0] - b[0]), list: res.filter(x => x.items.length) };
}
/** Простой лист «название | число»: блоки разделены пустыми строками. */
function lists(g) {
  const res = []; let b = null;
  for (const r of g) { const n = cell(r[0]), v = r.slice(1).find(x => cell(x)); if (!n && v === undefined) { b = null; continue; } if (!b) res.push(b = []); if (n) b.push([n, v]); else if (b.length) b.at(-1)[1] = [b.at(-1)[1], v].map(cell).filter(Boolean).join(', '); }
  return res;
}

/* ---------- экраны ---------- */
let sheet = '', pick = {};
const go = s => { sheet = s; pick = {}; shown = ''; render(); }, set = p => { Object.assign(pick, p); render(); };
const pct = x => (x * 100).toLocaleString('ru-RU', { maximumFractionDigits: Math.abs(x) < .1 && x ? 1 : 0 }) + ' %';
const dateName = d => { const m = monthName(d); return m.slice(0, 3) + ' ' + d.slice(2, 4); };
const dec = (n, s) => n.toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + ' ' + s;
const lines = rows => h('div', { class: 'card lines num' }, rows.filter(Boolean).map(([a, b]) => h('p', {}, h('span', {}, a), h('b', {}, b))));
const chips = (names, cur, fn) => names.length > 1 && h('div', { class: 'row periods' }, names.map((n, i) => h('button', { class: 'chip', pressed: i === cur, onclick: () => fn(i) }, n)));
/** Столбики: cols = [[подпись, число, полное название]], k = выбранный, avg = линия среднего. */
function columns(cols, k, cur, fn, avg, color = 'out') {
  const top = Math.max(1, ...cols.map(c => c[1]));
  return [h('div', { class: 'legend' }, avg > 0 && h('span', {}, h('i', { class: 'line' }), 'среднее ' + euro(avg, cur)), h('span', { class: 'top num' }, 'максимум ' + euro(top, cur))),
    h('div', { class: 'chart one' }, avg > 0 && h('u', { class: 'avg', style: `--a:${avg / top}` }), cols.map(([s, v, full], i) => h('button', { pressed: i === k, 'aria-label': `${full || s}: ${euro(v, cur)}`, onclick: () => fn(i) },
      h('span', { class: 'cols' }, h('i', { class: color, style: `height:${Math.max(0, v) / top * 100}%` })), h('small', {}, s))))];
}
/** Лист целиком, строка в строку. */
function rawTable(name, from = 0, to) {
  const g = (base.sheets?.[name] || []).slice(from, to), used = [...Array(Math.max(0, ...g.map(r => r.length))).keys()].filter(c => g.some(r => cell(r[c])));
  if (!used.length) return null;
  const f = v => isNum(v) ? v.toLocaleString('ru-RU', { maximumFractionDigits: 2 }) : DATE.test(cell(v)) ? cell(v).split('-').reverse().join('.') : cell(v);
  return h('details', { class: 'card table raw' }, h('summary', {}, `Лист «${name}» как в таблице`), h('div', { class: 'wide' }, h('table', { class: 'num' }, g.filter(r => r.some(cell)).map(r => h('tr', {}, used.map(c => h('td', {}, f(r[c]))))))));
}
const back = title => h('div', { class: 'month' }, h('button', { 'aria-label': 'Ко всем таблицам', onclick: () => go('') }, icon('chevron-left')), h('h1', {}, title), h('span', {}));

/** Что есть: из листов, а если скрипт таблицы ещё старый, то хотя бы прошлые годы. */
function tables() {
  const s = base.sheets, past = base.past || [];
  if (!s) return { out: past.filter(p => p.months.length).map(p => ({ title: String(p.year), cur: '₽', months: p.months.map(x => monthName(x.m)), totals: p.months.map(x => x.out), cats: p.cats.map(([n, v]) => [cap(n), v]).filter(c => c[1].some(Boolean)) })),
    inc: past.filter(p => p.jobs.length).map(p => { const jobs = p.jobs.map(([name, sum, hours]) => ({ name, sum, hours })), hours = total(jobs.map(x => x.hours)); return { title: String(p.year), cur: '₽', jobs, sum: p.total, hours, rate: hours ? p.total / hours : 0, avg: p.avg, family: 0, profs: [] }; }), tours: [], old: true };
  const o = s['расходы'] || [];
  return { out: outBlocks(o), inc: inBlocks(s['доходы'] || []), ...sideBlocks(o), save: savings(s['накопления'] || []), trips: trips(s['путешествия'] || []), money: lists(s['валенсия'] || []), body: lists(s['тело'] || []) };
}
function viewSheets() {
  const t = tables();
  if (sheet) { const v = SHEETS[sheet]?.(t); if (v) return v; sheet = ''; }
  const mini = (v, c) => { const top = Math.max(1, ...v); return h('span', { class: 'mini ' + c, 'aria-hidden': 'true' }, v.map(x => h('i', { style: `height:${Math.max(4, x / top * 100)}%` }))); };
  const item = (id, title, big, sub, v) => h('button', { class: 'card sheet', onclick: () => go(id) }, h('span', {}, h('b', {}, title), h('strong', { class: 'num' }, big), h('small', {}, sub)), v?.length > 1 && mini(v, ['out', 'trips', 'move'].includes(id) ? 'spend' : ''));
  const o = t.out[0], i = t.inc[0], y = t.trips?.years.at(-1), left = t.money?.find(b => b[0][0].startsWith('денег осталось'));
  const list = [
    t.save && item('save', 'Накопления', euro(t.save.totals.at(-1), '₽'), 'как росли и где лежат', t.save.totals),
    o && item('out', 'Расходы', euro(total(o.totals) / o.totals.length, o.cur), `в среднем за месяц, ${o.title}`, o.totals),
    i && item('inc', 'Доходы', euro(i.sum, i.cur), `${i.title}: проекты и цена часа`, i.jobs.map(x => x.sum).sort((a, b) => b - a).slice(0, 8)),
    left && item('money', 'Деньги сейчас', euro(left[0][1]), 'наличные, карта, запас', left.slice(1).map(x => x[1]).filter(isNum)),
    y && item('trips', 'Путешествия', euro(y[1], '₽'), `за ${y[0]} год, билеты и гостиницы`, t.trips.years.map(x => x[1])),
    t.move && item('move', 'Переезд', euro(t.move.sum, '₽'), 'на что ушло', t.move.items.map(x => x[1])),
    ...t.tours.map((x, n) => item('tour' + n, `Проект «${x.title}»`, euro(x.in - x.out), 'доходы минус расходы', [x.out, x.in])),
    t.body?.length > 0 && item('body', 'Тело', `${total(t.body.map(b => b.length - 1))}`, 'мерок и размеров')].filter(Boolean);
  return [syncCard(), h('h1', {}, 'Таблицы'), h('p', { class: 'hint' }, 'Всё, что записано в Google-таблице. Нажми, чтобы открыть графики.'), h('div', { class: 'sheets' }, list),
    !list.length && h('p', { class: 'empty-state' }, 'Данные ещё не пришли из таблицы.'), t.old && h('p', { class: 'hint' }, 'Накопления, путешествия и остальные листы появятся, когда обновится скрипт в Google-таблице.')];
}
function sheetOut(t) {
  const n = pick.n || 0, b = t.out[n]; if (!b) return null;
  const c = b.cats.find(x => x[0] === pick.cat), v = c ? c[1] : b.totals, k = pick.m ?? -1, len = v.length, avg = total(v) / len, all = total(b.totals);
  const rows = b.cats.map(([name, a]) => [name, k < 0 ? total(a) / len : a[k]]).filter(x => x[1] > 0).sort((x, y) => y[1] - x[1]), whole = k < 0 ? all / len : b.totals[k], top = rows[0]?.[1] || 1;
  return [back('Расходы'), chips(t.out.map(x => `${x.title}, ${x.cur}`), n, i => { pick = { n: i }; render(); }),
    h('section', { class: 'hero' }, h('p', {}, c ? c[0] + ': в среднем за месяц' : 'В среднем за месяц'), h('strong', { class: 'num' }, euro(avg, b.cur)), h('small', {}, `всего ${euro(total(v), b.cur)} за ${len} ${plural(len, 'месяц', 'месяца', 'месяцев')}`)),
    h('h2', {}, c ? c[0] + ' по месяцам' : 'По месяцам'), h('div', { class: 'card pad16' }, columns(v.map((x, i) => [b.months[i].slice(0, 3), x, b.months[i]]), k, b.cur, i => set({ m: i === k ? -1 : i }), avg),
      k < 0 ? h('p', { class: 'hint in-card' }, 'Нажми на месяц или на категорию ниже.') : h('div', { class: 'picked num' }, h('b', {}, cap(b.months[k])), h('p', {}, h('span', {}, c ? c[0] : 'Потратили'), euro(v[k], b.cur)), h('p', {}, h('span', {}, v[k] >= avg ? 'Больше среднего на' : 'Меньше среднего на'), euro(Math.abs(v[k] - avg), b.cur)))),
    c && h('button', { class: 'chip', onclick: () => set({ cat: '' }) }, icon('chevron-left'), 'Все категории'),
    h('h2', {}, k < 0 ? 'Категории, в среднем за месяц' : 'Категории: ' + b.months[k]), h('div', { class: 'card rates' }, rows.map(([name, x]) => h('button', { class: 'bar rate', pressed: name === pick.cat, onclick: () => set({ cat: name === pick.cat ? '' : name }) },
      h('p', {}, h('span', {}, name, h('small', { class: 'inl' }, pct(x / whole))), h('b', { class: 'num' }, euro(x, b.cur))), h('span', { class: 'track' }, h('i', { class: 'spent', style: `width:${x / top * 100}%` }))))),
    h('details', { class: 'card table' }, h('summary', {}, 'Категории по всем месяцам'), h('div', { class: 'wide' }, h('table', { class: 'num' }, h('tr', {}, ['', ...b.months.map(m => m.slice(0, 3)), 'сред.'].map(x => h('th', {}, x))),
      [['Итого', b.totals], ...b.cats].map(([name, a]) => h('tr', {}, h('td', {}, name), [...a, total(a) / len].map(x => h('td', {}, x ? Math.round(x).toLocaleString('ru-RU') : '–'))))))), rawTable('расходы')];
}
function sheetInc(t) {
  const n = pick.n || 0, b = t.inc[n]; if (!b) return null;
  const by = pick.by || 'sum', val = x => by === 'rate' ? (x.hours ? x.sum / x.hours : 0) : x[by], show = x => by === 'hours' ? hrs(Math.round(x.hours * 10) / 10) : by === 'rate' ? (x.hours ? dec(x.sum / x.hours, b.cur) : 'нет часов') : euro(x.sum, b.cur);
  const rows = [...b.jobs].sort((x, y) => val(y) - val(x)), top = Math.max(1, ...rows.map(val)), pt = Math.max(1, ...b.profs.map(x => x.rate));
  return [back('Доходы'), chips(t.inc.map(x => `${x.title}, ${x.cur}`), n, i => { pick = { n: i }; render(); }),
    h('section', { class: 'hero' }, h('p', {}, 'Заработано'), h('strong', { class: 'num' }, euro(b.sum, b.cur)), h('small', {}, `${b.title}, ${hrs(Math.round(b.hours))}`)),
    h('div', { class: 'pair num' }, h('div', {}, 'Средняя цена часа', h('b', {}, b.rate ? dec(Math.round(b.rate * 10) / 10, b.cur) : '–')), h('div', {}, 'В среднем за месяц', h('b', {}, b.avg ? euro(b.avg, b.cur) : '–'))),
    b.family > 0 && h('p', { class: 'hint' }, `Вдвоём в среднем за месяц: ${euro(b.family, b.cur)}.`),
    h('h2', {}, 'Проекты'), h('div', { class: 'seg' }, [['sum', 'Доход'], ['rate', 'Цена часа'], ['hours', 'Часы']].map(([id, l]) => h('button', { pressed: by === id, onclick: () => set({ by: id }) }, l))),
    h('div', { class: 'card rates' }, rows.map(x => h('div', { class: 'bar rate' }, h('p', {}, h('span', {}, x.name), h('b', { class: 'num' }, show(x))), h('span', { class: 'track' }, h('i', { style: `width:${val(x) / top * 100}%` })),
      h('small', {}, [by !== 'sum' && euro(x.sum, b.cur), by !== 'hours' && (x.hours ? hrs(x.hours) : 'часы не указаны'), by !== 'rate' && x.hours > 0 && dec(x.sum / x.hours, b.cur) + ' в час'].filter(Boolean).join(', '))))),
    b.profs.length > 0 && [h('h2', {}, 'По профессиям, цена часа'), h('div', { class: 'card rates' }, [...b.profs].sort((x, y) => y.rate - x.rate).map(x => h('div', { class: 'bar rate' }, h('p', {}, h('span', {}, x.name), h('b', { class: 'num' }, euro(x.rate, b.cur))), h('span', { class: 'track' }, h('i', { style: `width:${x.rate / pt * 100}%` })),
      h('small', {}, `${pct(x.time)} времени` + (x.money ? `, ${pct(x.money)} заработка` : '')))))], rawTable('доходы')];
}
function sheetSave({ save: s }) {
  if (!s) return null;
  const last = s.dates.length - 1, k = pick.m ?? last, d = s.totals[k] - (s.totals[k - 1] ?? s.totals[k]), all = total(s.groups.map(x => x.sums[k])), gap = all - s.totals[k], lost = s.groups.flatMap(x => x.items).find(a => Math.abs(a[1][k] - gap) < 1), rows = s.groups.map(x => [x.name, x.sums[k], x]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]), eur = s.rates.find(r => /eur/i.test(r[0]))?.[1];
  return [back('Накопления'),
    h('section', { class: 'hero long' }, h('p', {}, k === last ? 'Сейчас накоплено' : 'Было накоплено, ' + dateName(s.dates[k])), h('strong', { class: 'num' }, euro(s.totals[k], '₽')),
      h('small', {}, k === last && eur > 0 ? `около ${euro(s.totals[k] / eur)} по курсу из таблицы` : 'запись от ' + s.dates[k].split('-').reverse().join('.'))),
    h('h2', {}, 'Как менялось'), h('div', { class: 'card pad16' }, columns(s.totals.map((v, i) => [dateName(s.dates[i]), v]), k, '₽', i => set({ m: i }), 0, 'in'),
      h('div', { class: 'picked num' }, h('b', {}, cap(monthName(s.dates[k])) + ' ' + s.dates[k].slice(0, 4)), h('p', {}, h('span', {}, 'Накоплено'), euro(s.totals[k], '₽')), k > 0 && h('p', {}, h('span', {}, d >= 0 ? 'Прибавилось' : 'Убавилось'), euro(Math.abs(d), '₽')))),
    Math.abs(gap) >= 1 && h('p', { class: 'hint warn' }, `Счета в сумме дают ${euro(all, '₽')}, а в строке «ИТОГО» записано ${euro(s.totals[k], '₽')}. ` + (lost ? `Похоже, формула в таблице пропускает «${lost[0]}».` : 'Проверь формулу в таблице.')),
    h('h2', {}, 'Где лежат'), rows.map(([name, v, x]) => h('details', { class: 'card group gain' }, h('summary', {}, h('div', { class: 'bar' }, h('p', {}, h('span', {}, name, h('small', {}, pct(v / all))), h('b', { class: 'num' }, euro(v, '₽'))), h('i', { style: `width:${v / rows[0][1] * 100}%` }))),
      x.items.filter(a => a[1][k]).map(([n, a]) => h('p', { class: 'num' }, h('span', {}, n), euro(a[k], '₽'))))),
    h('p', { class: 'hint' }, 'Нажми на строку, чтобы увидеть счета внутри.'),
    s.checks.length > 0 && [h('h2', {}, 'Вложения: положили и стало'), s.checks.map(x => { const top = Math.max(x.put, x.now, 1); return h('div', { class: 'card gain' }, h('p', { class: 'cap' }, h('b', {}, x.name), x.year !== null && h('span', {}, `${x.year > 0 ? '+' : ''}${pct(x.year)} в год`)), bars([['Положили', x.put], ['Стало', x.now]], top, x.cur)); })],
    s.rates.length > 0 && [h('h2', {}, 'Курсы в таблице'), lines(s.rates.map(([n, v]) => [n.replace(/^курс /i, ''), dec(v, '₽')]))], rawTable('накопления')];
}
function sheetTrips({ trips: t }) {
  if (!t?.years.length && !t?.list.length) return null;
  const y = t.years, k = pick.m ?? y.length - 1;
  return [back('Путешествия'), y.length > 0 && [h('section', { class: 'hero long' }, h('p', {}, `Потрачено за ${y[k][0]} год`), h('strong', { class: 'num' }, euro(y[k][1], '₽')), h('small', {}, `за все годы ${euro(total(y.map(x => x[1])), '₽')}`)),
    h('h2', {}, 'По годам'), h('div', { class: 'card pad16' }, columns(y, k, '₽', i => set({ m: i })))],
    ['км', 'ночь'].map(kind => { const l = t.list.filter(x => x.kind === kind); return l.length > 0 && [h('h2', {}, kind === 'км' ? 'Билеты' : 'Гостиницы'), l.map(x => { const top = Math.max(...x.items.map(a => a.sum)); return h('div', { class: 'card' }, h('p', { class: 'cap' }, h('b', {}, x.title), h('span', { class: 'num' }, euro(total(x.items.map(a => a.sum)), '₽'))),
      x.items.map(a => h('div', { class: 'bar' }, h('p', {}, h('span', {}, a.name), h('b', { class: 'num' }, euro(a.sum, '₽'))), h('i', { style: `width:${a.sum / top * 100}%` }), a.n > 0 && h('small', { class: 'under' }, kind === 'км' ? `${a.n.toLocaleString('ru-RU')} км, ${dec(a.each, '₽')} за км на человека` : `${a.n} ${plural(a.n, 'ночь', 'ночи', 'ночей')}, ${euro(a.each, '₽')} за ночь`)))); })]; }),
    rawTable('путешествия')];
}
function sheetMoney({ money: m }) {
  if (!m?.length) return null;
  const find = s => m.find(b => b[0][0].startsWith(s)), left = find('денег осталось'), out = find('траты'), inc = find('доход'), time = find('мес без работы'), mon = time?.[0][1];
  const part = (t, b, c = '') => { const r = b?.slice(1).filter(x => isNum(x[1])).map(([n, v]) => [cap(n), v]).sort((a, c) => c[1] - a[1]); return r?.length > 0 && [h('h2', {}, t), h('div', { class: 'card ' + c }, bars(r, Math.max(1, r[0][1])))]; };
  return [back('Деньги сейчас'), left && h('section', { class: 'hero' }, h('p', {}, 'Осталось'), h('strong', { class: 'num' }, euro(left[0][1])), h('small', {}, 'всё пересчитано в евро')),
    h('div', { class: 'pair num' }, h('div', {}, 'Доход в месяц', h('b', {}, isNum(inc?.[0][1]) ? euro(inc[0][1]) : '–')), h('div', {}, 'Траты в месяц', h('b', {}, isNum(out?.[0][1]) ? euro(out[0][1]) : '–'))),
    isNum(mon) && mon > 0 && h('p', { class: 'hint' }, `Если доход и траты не изменятся, денег хватит на ${Math.floor(mon)} ${plural(Math.floor(mon), 'месяц', 'месяца', 'месяцев')}.`),
    part('Где лежат', left, 'gain'), part('Из чего складываются траты', out), rawTable('валенсия')];
}
const sheetMove = ({ move: m }) => m && [back('Переезд'), h('section', { class: 'hero long' }, h('p', {}, 'Всего на переезд'), h('strong', { class: 'num' }, euro(m.sum, '₽'))), h('h2', {}, 'На что ушло'),
  h('div', { class: 'card' }, bars([...m.items].sort((a, b) => b[1] - a[1]).map(([n, v]) => [n, v, pct(v / m.sum)]), Math.max(1, ...m.items.map(x => x[1])), '₽'))];
const sheetTour = n => ({ tours }) => { const x = tours[n]; if (!x) return null; const top = Math.max(1, ...x.ins.map(a => a[1]), ...x.outs.map(a => a[1])), d = x.in - x.out;
  return [back(`Проект «${x.title}»`), h('section', { class: 'hero ' + (d >= 0 ? 'good' : 'bad') }, h('p', {}, d >= 0 ? 'Осталось после расходов' : 'Ушли в минус'), h('strong', { class: 'num' }, euro(Math.abs(d)))),
    h('div', { class: 'pair num' }, h('div', {}, 'Доходы', h('b', {}, euro(x.in))), h('div', {}, 'Расходы', h('b', {}, euro(x.out)))), h('h2', {}, 'Доходы'), h('div', { class: 'card gain' }, bars(x.ins, top)), h('h2', {}, 'Расходы'), h('div', { class: 'card' }, bars(x.outs, top))]; };
const sheetBody = ({ body }) => body?.length > 0 && [back('Тело'), body.map(b => { const [t, v] = b[0], own = b.length > 1; return [h('h2', {}, cap(t) + (DATE.test(cell(v)) ? ', ' + cell(v).split('-').reverse().join('.') : '')), own && lines(b.slice(1).map(([n, x]) => [cap(n), isNum(x) ? x.toLocaleString('ru-RU') : cell(x)]))]; }), rawTable('тело')];
const SHEETS = { out: sheetOut, inc: sheetInc, save: sheetSave, trips: sheetTrips, money: sheetMoney, move: sheetMove, body: sheetBody, tour0: sheetTour(0), tour1: sheetTour(1), tour2: sheetTour(2), tour3: sheetTour(3) };
