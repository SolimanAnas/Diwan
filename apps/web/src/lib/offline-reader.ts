import {
  DIACRITICS_PATTERN,
  FORMAT_CHARS_PATTERN,
  SEARCH_LETTER_FOLDS,
  TATWEEL,
} from '@workspace/arabic';

/**
 * The offline page is standalone HTML with no app bundle, so the reader that
 * serves the downloaded archive when the network is gone ships as one inline
 * module script. It talks to the same cached SQLite worker as the online app.
 * The search normaliser is built from the shared package's own patterns and fold
 * table (see offline-reader.test.ts for the parity check with normalizeForSearch).
 */
export function normalizerSource(): string {
  return `
const FOLDS = ${JSON.stringify(SEARCH_LETTER_FOLDS)};
const FORMAT_RE = new RegExp(${JSON.stringify(FORMAT_CHARS_PATTERN)}, 'gu');
const DIA_RE = new RegExp(${JSON.stringify(DIACRITICS_PATTERN)}, 'gu');
const TATWEEL_RE = new RegExp(${JSON.stringify(TATWEEL)}, 'gu');
const FOLD_RE = new RegExp('[' + Object.keys(FOLDS).join('') + ']', 'gu');
function norm(text) {
  return text.normalize('NFKC').replace(FORMAT_RE, '').replace(DIA_RE, '').replace(TATWEEL_RE, '')
    .replace(FOLD_RE, (c) => FOLDS[c] ?? c)
    .replace(/[\\u0660-\\u0669\\u06F0-\\u06F9]/gu, (d) => { const c = d.codePointAt(0); return String(c - (c >= 0x06f0 ? 0x06f0 : 0x0660)); })
    .replace(/[^\\p{L}\\p{N}\\s]/gu, ' ').toLowerCase().replace(/\\s+/gu, ' ').trim();
}`;
}

export function offlineReaderScript(): string {
  return `${normalizerSource()}
const PAGE = 20;
const app = document.getElementById('reader');
const fallback = document.getElementById('fallback');
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) { if (k === 'class') el.className = v; else el.setAttribute(k, v); }
  for (const kid of kids) el.append(kid);
  return el;
}
const worker = new Worker('/diwan-sqlite-worker.js', { type: 'module' });
let nextId = 1; const pending = new Map();
worker.onmessage = (e) => { const d = e.data; if (!d || d.id === undefined) return; const s = pending.get(d.id); if (!s) return; pending.delete(d.id); d.ok ? s.ok(d.result) : s.err(new Error(d.error)); };
worker.onerror = () => { for (const s of pending.values()) s.err(new Error('worker')); pending.clear(); };
const call = (method, params) => new Promise((ok, err) => { const id = nextId++; pending.set(id, { ok, err }); worker.postMessage({ id, method, params }); });

function searchForm(q) {
  const input = h('input', { type: 'search', name: 'q', value: q, placeholder: 'ابحث في الأرشيف المحلي', enterkeyhint: 'search', autocomplete: 'off', 'aria-label': 'ابحث في الأرشيف المحلي' });
  return h('form', { action: '/library', method: 'get', role: 'search', class: 'search' }, input, h('button', { type: 'submit' }, 'ابحث'));
}
function verse(v) { const li = h('li', { class: 'v', id: 'v' + v.position }); li.append(h('span', {}, v.sadr)); if (v.ajuz) li.append(h('span', {}, v.ajuz)); return li; }
const link = (href, text, cls) => h('a', cls ? { href, class: cls } : { href }, text);

async function render(status) {
  const path = decodeURIComponent(location.pathname);
  const params = new URLSearchParams(location.search);
  app.append(h('p', { class: 'note' }, 'أنت دون اتصال، وتقرأ من الأرشيف المحفوظ على جهازك.'));
  let m;
  if ((m = path.match(/^\\/poems\\/([a-z0-9-]+)$/u))) {
    const data = await call('poem', { slug: m[1] });
    if (!data) { app.append(h('h1', {}, 'قصيدة غير موجودة في الأرشيف')); return; }
    const { poem, verses } = data;
    app.append(h('h1', {}, poem.titleAr || (verses[0] && verses[0].sadr) || 'قصيدة'));
    if (poem.poetName) app.append(h('p', { class: 'meta' }, link('/poets/' + poem.poetSlug, poem.poetName), poem.meterName ? ' — بحر ' + poem.meterName : ''));
    const ol = h('ol', { class: 'verses' }); verses.forEach((v) => ol.append(verse(v))); app.append(ol);
    app.append(h('p', { class: 'meta' }, 'المصدر: ' + poem.sourceTitle + (poem.sourceLicense ? ' (' + poem.sourceLicense + ')' : '')));
    return;
  }
  if ((m = path.match(/^\\/poets\\/([a-z0-9-]+)$/u))) {
    const pp = Math.max(1, parseInt(params.get('page') || '1', 10) || 1);
    const data = await call('poet', { slug: m[1], page: pp });
    if (!data) { app.append(h('h1', {}, 'شاعر غير موجود في الأرشيف')); return; }
    app.append(h('h1', {}, data.poet.nameAr), h('p', { class: 'meta' }, data.total.toLocaleString('ar') + ' قصيدة'));
    const ul = h('ul', { class: 'list' });
    data.poems.forEach((p) => { const li = h('li', {}); li.append(link('/poems/' + p.slug, p.titleAr || p.firstSadr || 'قصيدة', 'title'), h('span', { class: 'meta' }, p.firstSadr + (p.firstAjuz ? ' … ' + p.firstAjuz : ''))); ul.append(li); });
    app.append(ul);
    const pnav = h('nav', { class: 'pager', 'aria-label': 'صفحات القصائد' });
    if (pp > 1) pnav.append(link(path + (pp > 2 ? '?page=' + (pp - 1) : ''), 'السابق'));
    if (data.hasMore) pnav.append(link(path + '?page=' + (pp + 1), 'التالي'));
    if (pnav.childNodes.length) app.append(pnav);
    return;
  }
  const q = (params.get('q') || '').slice(0, 200);
  const page = Math.max(1, Math.min(50, parseInt(params.get('page') || '1', 10) || 1));
  app.append(h('h1', {}, 'المكتبة'), searchForm(q));
  if (!norm(q)) { app.append(h('p', { class: 'meta' }, 'اكتب كلمة من بيت لتبحث في ' + status.counts.verses.toLocaleString('ar') + ' بيت.')); return; }
  const res = await call('search', { qNorm: norm(q), page, pageSize: PAGE });
  app.append(h('p', { class: 'meta', 'aria-live': 'polite' }, res.total ? res.total.toLocaleString('ar') + ' نتيجة' : 'لا نتائج'));
  const ol = h('ol', { class: 'results' });
  res.hits.forEach((hit) => {
    const li = h('li', {});
    const a = link('/poems/' + hit.poemSlug + '#v' + hit.position, '', 'verse-link'); a.append(h('span', {}, hit.sadr)); if (hit.ajuz) a.append(h('span', {}, hit.ajuz));
    li.append(a, h('p', { class: 'meta' }, hit.poetName || 'مجهول القائل', hit.poemTitle ? ' — «' + hit.poemTitle + '»' : ''));
    ol.append(li);
  });
  app.append(ol);
  const nav = h('nav', { class: 'pager', 'aria-label': 'صفحات النتائج' });
  const href = (n) => '/library?q=' + encodeURIComponent(q) + (n > 1 ? '&page=' + n : '');
  if (page > 1) nav.append(link(href(page - 1), 'السابق'));
  if (res.hasMore) nav.append(link(href(page + 1), 'التالي'));
  if (nav.childNodes.length) app.append(nav);
}

(async () => {
  try {
    if (!navigator.storage?.getDirectory) return;
    const status = await call('init', { basePath: '' });
    if (!status.installed || status.damaged) return;
    fallback.hidden = true; app.hidden = false; document.getElementById('app-main').classList.add('reading');
    await render(status);
  } catch { /* keep the plain offline message */ }
})();`;
}
