'use strict';
/* Расчёты без экрана: на вход записи и настройки таблицы, на выход числа. */
const OUT = 'расход', IN = 'доход', DEBT = 'долг', PER_MONTH = 30.41; // столько же дней в месяце считает сама таблица
const monthOf = d => d.slice(0, 7);
const shift = (m, d) => { const x = new Date(Date.UTC(+m.slice(0, 4), m.slice(5) - 1 + d, 1)); return x.toISOString().slice(0, 7); };
const daysIn = m => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate();
const dayNo = d => Date.parse(d + 'T00:00:00Z') / 864e5;
const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);

/** Аренда и связь: если их внесли в месяце сами, берётся внесённое, иначе постоянная сумма с листа «валенсия». */
function fixedFor(entries, base, m) {
  if (!base.start?.out || m < monthOf(base.start.out)) return [];
  return Object.entries(base.fixed || {}).filter(([name, v]) => v && !entries.some(e => e.kind === OUT && e.cat === 'квартира' && monthOf(e.date) === m && e.detail.endsWith(name)));
}

/** Сколько денег должно быть сейчас: прошлая сверка плюс всё, что записано после неё. Время создания записи зашито в начало id. */
function expected(entries, check) {
  const after = e => e.date > check.date || e.date === check.date && !e.id.startsWith('old-') && parseInt(e.id, 36) > check.ts;
  return check.total + sum(entries.filter(after), e => e.kind === IN ? e.amount : e.kind === OUT ? -e.amount : 0);
}
/** Аренда и связь, которые не записаны отдельно: за каждый месяц, начавшийся после сверки, иначе за текущий. */
function fixedSince(entries, base, now) {
  const cur = monthOf(now); let m = shift(monthOf(base.check.date), 1), s = 0;
  if (m > cur) m = cur;
  for (; m <= cur; m = shift(m, 1)) s += sum(fixedFor(entries, base, m), x => x[1]);
  return s;
}

function analyse(entries, base, now) {
  const cur = monthOf(now), dates = entries.map(e => e.date).filter(d => d <= now).sort();
  const start = { out: base.start?.out || dates[0] || now, in: base.start?.in || dates[0] || now };
  const partial = new Set(base.partial || []), months = [];
  for (let m = monthOf(start.out < start.in ? start.out : start.in); m <= cur; m = shift(m, 1)) {
    const list = entries.filter(e => monthOf(e.date) === m), fixed = sum(fixedFor(entries, base, m), x => x[1]);
    months.push({ m, in: sum(list.filter(e => e.kind === IN), e => e.amount), out: sum(list.filter(e => e.kind === OUT), e => e.amount) + fixed, fixed, hours: sum(list, e => e.hours), partial: partial.has(m) });
  }
  /** Сколько дней учёта попало в месяц m, если учёт начат from и идёт по сегодня. */
  const days = (m, from) => Math.max(0, Math.min(dayNo(now), dayNo(m + '-01') + daysIn(m) - 1) - Math.max(dayNo(from), dayNo(m + '-01')) + 1);
  const used = months.filter(x => !x.partial && days(x.m, start.out) > 0);
  const inSpan = sum(months, x => days(x.m, start.in)) / PER_MONTH, outSpan = sum(used, x => days(x.m, start.out)) / PER_MONTH;
  // Первые дни учёта дали бы дикое среднее, поэтому срок не меньше месяца
  const avg = (v, span) => v / Math.max(span, 1);
  const okMonth = new Set(used.map(x => x.m)), outs = entries.filter(e => e.kind === OUT && okMonth.has(monthOf(e.date)));
  const cats = new Map();
  for (const e of outs) { const c = e.cat === 'квартира' && e.detail.endsWith('связь') ? 'связь' : e.cat; cats.set(c, (cats.get(c) || 0) + e.amount); }
  const fixedAvg = used.length ? sum(used, x => x.fixed) / used.length : 0;
  const by = new Map(); for (const x of used) for (const [n, v] of fixedFor(entries, base, x.m)) by.set(n, (by.get(n) || 0) + v / used.length);
  const avgIn = avg(sum(months, x => x.in), inSpan), avgOut = avg(sum(outs, e => e.amount), outSpan) + fixedAvg;
  const work = entries.filter(e => e.kind === IN), hours = sum(work, e => e.hours), rate = hours ? sum(work, e => e.amount) / hours : 0;
  return { months, used, avgIn, avgOut, fixedBy: [...by], diff: avgIn - avgOut, cats: [...cats].map(([c, a]) => [c, avg(a, outSpan)]).sort((a, b) => b[1] - a[1]), hours, rate, savings: base.savings || 0, needHours: rate ? avgOut / rate : 0, avgHours: avg(hours, inSpan), enough: outs.length > 0 && work.length > 0 };
}

/** Цена часа по работам одного человека. Совет даётся только там, где набралось 10 часов. */
function jobStats(entries, who) {
  const g = new Map();
  for (const e of entries) if (e.kind === IN && e.who === who) { const x = g.get(e.cat) || { name: e.cat, sum: 0, hours: 0, n: 0 }; x.sum += e.amount; x.hours += e.hours; x.n++; g.set(e.cat, x); }
  const jobs = [...g.values()], total = sum(jobs, j => j.sum), hours = sum(jobs, j => j.hours), rate = hours ? total / hours : 0;
  for (const j of jobs) {
    j.rate = j.hours ? j.sum / j.hours : 0;
    j.tip = j.hours < 10 ? '' : j.rate >= rate * 1.15 ? 'more' : j.rate <= rate * 0.8 ? 'less' : 'ok';
  }
  return { jobs: jobs.sort((a, b) => b.rate - a.rate), total, hours, rate };
}

/** Одинаковые траты в один день у двоих: возможно, оба внесли одну покупку. */
function doubles(entries) {
  const g = new Map(), out = new Set();
  for (const e of entries) if (e.kind === OUT && !e.id.startsWith('old-')) { const k = e.date + '|' + e.cat + '|' + e.amount; (g.get(k) || g.set(k, []).get(k)).push(e); }
  for (const l of g.values()) if (new Set(l.map(e => e.who)).size > 1) l.forEach(e => out.add(e.id));
  return out;
}
