import {
  DIACRITICS_PATTERN,
  FORMAT_CHARS_PATTERN,
  SEARCH_LETTER_FOLDS,
  TATWEEL,
} from '@workspace/arabic';
import { SNAPSHOT_DB, SNAPSHOT_STORE } from './offline-snapshots';

/**
 * The offline page is standalone HTML with no app bundle, so the reader that
 * serves the downloaded archive when the network is gone ships as one inline
 * module script. It talks to the same cached SQLite worker as the online app.
 * It also shows the on-device snapshots of the person's مجلس feed and السجال
 * (see offline-snapshots.ts), so the last things they saw stay readable.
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
const DB_NAME = ${JSON.stringify(SNAPSHOT_DB)};
const STORE = ${JSON.stringify(SNAPSHOT_STORE)};
const PAGE = 20;
const app = document.getElementById('reader');
const fallback = document.getElementById('fallback');
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) { if (k === 'class') el.className = v; else el.setAttribute(k, v); }
  for (const kid of kids) el.append(kid);
  return el;
}
let worker = null; let nextId = 1; const pending = new Map();
function getWorker() {
  if (worker) return worker;
  worker = new Worker('/diwan-sqlite-worker.js', { type: 'module' });
  worker.onmessage = (e) => { const d = e.data; if (!d || d.id === undefined) return; const s = pending.get(d.id); if (!s) return; pending.delete(d.id); d.ok ? s.ok(d.result) : s.err(new Error(d.error)); };
  worker.onerror = () => { for (const s of pending.values()) s.err(new Error('worker')); pending.clear(); };
  return worker;
}
const call = (method, params) => new Promise((ok, err) => { const id = nextId++; pending.set(id, { ok, err }); getWorker().postMessage({ id, method, params }); });

// ---- the person's own pages, from the on-device snapshots ----
function openDb() {
  return new Promise((ok, err) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore(STORE, { keyPath: 'key' }); };
    r.onsuccess = () => ok(r.result); r.onerror = () => err(r.error);
  });
}
async function snapshot(key) {
  try {
    const db = await openDb();
    const store = db.transaction(STORE, 'readonly').objectStore(STORE);
    const get = (k) => new Promise((ok) => { const q = store.get(k); q.onsuccess = () => ok(q.result || null); q.onerror = () => ok(null); });
    const [meta, rec] = await Promise.all([get('meta'), get(key)]);
    db.close();
    return meta && rec && meta.userId === rec.userId ? rec : null;
  } catch { return null; }
}
async function snapshotKeys(prefix) {
  try {
    const db = await openDb();
    const store = db.transaction(STORE, 'readonly').objectStore(STORE);
    const keys = await new Promise((ok) => { const q = store.getAllKeys(); q.onsuccess = () => ok(q.result); q.onerror = () => ok([]); });
    db.close();
    return keys.filter((k) => String(k).startsWith(prefix));
  } catch { return []; }
}
const fmtDate = (iso) => { try { return new Date(iso).toLocaleDateString('ar', { dateStyle: 'medium' }); } catch { return ''; } };
const fmtTime = (iso) => { try { return new Date(iso).toLocaleString('ar', { dateStyle: 'medium', timeStyle: 'short' }); } catch { return ''; } };
const num = (n) => Number(n || 0).toLocaleString('ar');
const link = (href, text, cls) => h('a', cls ? { href, class: cls } : { href }, text);

function topNav(path) {
  const nav = h('nav', { class: 'topnav', 'aria-label': 'الأقسام' });
  [['/feed', 'المجلس'], ['/duels', 'السجال'], ['/library', 'المكتبة']].forEach(([href, text]) => {
    const a = link(href, text); if (path === href || path.startsWith(href + '/')) a.setAttribute('aria-current', 'page'); nav.append(a);
  });
  return nav;
}
function savedNote(rec) { return h('p', { class: 'note' }, 'نسخة محفوظة على جهازك، آخر تحديث: ' + fmtTime(rec.savedAt)); }
function missing(what) { app.append(h('p', { class: 'meta' }, 'لم تُحفظ نسخة من ' + what + ' على هذا الجهاز بعد. افتحه مرة وأنت متصل، فيبقى متاحًا دون اتصال.')); }

function avatar(name, url) {
  if (url) return h('img', { class: 'avatar', src: url, alt: '', width: '40', height: '40', loading: 'lazy' });
  return h('span', { class: 'avatar', 'aria-hidden': 'true' }, Array.from((name || '').trim())[0] || '؟');
}
const KINDS = { verse: 'بيت', poem: 'قصيدة', original: 'من نظمه', thought: 'خاطرة', recitation: 'إلقاء' };
const ATTRIBUTION = { verified: 'موثّق', likely: 'مرجّح', unverified: 'غير موثّق', original: 'نص أصلي' };
function postCard(post) {
  const art = h('article', { class: 'post' });
  const head = h('header', { class: 'post-head' });
  const who = h('div', { class: 'who' });
  who.append(h('strong', {}, post.author.displayName), h('span', { class: 'meta' }, '@' + post.author.handle + ' · ' + (KINDS[post.kind] || '') + ' · ' + fmtDate(post.createdAt) + (post.editedAt ? ' (معدّل)' : '')));
  head.append(avatar(post.author.displayName, post.author.avatarUrl), who);
  art.append(head);
  if (post.replyTo && post.replyTo.handle) art.append(h('p', { class: 'meta' }, 'ردًّا على @' + post.replyTo.handle));
  if (post.poetryLines && post.poetryLines.length) {
    const ol = h('ol', { class: 'verses' });
    post.poetryLines.forEach((l) => { const li = h('li', { class: 'v' }); li.append(h('span', {}, l.sadr)); if (l.ajuz) li.append(h('span', {}, l.ajuz)); ol.append(li); });
    art.append(ol);
  } else if (post.verse) {
    const v = h('p', { class: 'v' }); v.append(h('span', {}, post.verse.sadr)); if (post.verse.ajuz) v.append(h('span', {}, post.verse.ajuz)); art.append(v);
  }
  if (post.body) art.append(h('p', { class: 'body' }, post.body));
  if (post.poem && post.poem.title) art.append(h('p', { class: 'meta' }, 'إلقاء: ', link('/poems/' + post.poem.slug, post.poem.title)));
  const attr = h('p', { class: 'meta' }, (post.kind === 'recitation' && post.attribution === 'verified' ? 'النص موثّق' : ATTRIBUTION[post.attribution] || ''));
  if (post.verse && (post.attribution === 'verified' || post.attribution === 'likely')) attr.append(' · ', link('/poems/' + post.verse.poemSlug + '#v', (post.verse.poetName || 'مجهول القائل') + (post.verse.poemTitle ? ' — ' + post.verse.poemTitle : '')));
  else if (post.claimedPoet) attr.append(' · ' + post.claimedPoet);
  art.append(attr);
  if (post.audio) art.append(h('p', { class: 'meta' }, 'تسجيل صوتي: يتطلب الاتصال'));
  art.append(h('p', { class: 'meta' }, num(post.likeCount) + ' إعجاب · ' + num(post.replyCount) + ' ردّ'));
  return art;
}
const FEED_TABS = [['following', 'من تتابعهم'], ['discover', 'اكتشف'], ['recordings', 'تسجيلات'], ['mine', 'منشوراتي']];
async function renderFeed(path, params) {
  const want = params.get('tab');
  const tab = FEED_TABS.some((t) => t[0] === want) ? want : 'following';
  app.append(topNav(path), h('h1', {}, 'المجلس'));
  const tabs = h('nav', { class: 'tabs', 'aria-label': 'أقسام المجلس' });
  FEED_TABS.forEach(([id, text]) => { const a = link('/feed' + (id === 'following' ? '' : '?tab=' + id), text); if (id === tab) a.setAttribute('aria-current', 'page'); tabs.append(a); });
  app.append(tabs);
  const rec = await snapshot('feed:' + tab);
  if (!rec) { missing('هذا القسم'); return; }
  app.append(savedNote(rec), h('p', { class: 'meta' }, 'تظهر هنا آخر المنشورات التي فتحتها؛ التفاعل والنشر والتسجيلات تحتاج إلى الاتصال.'));
  const list = h('div', { class: 'posts' }); rec.data.posts.forEach((p) => list.append(postCard(p))); app.append(list);
}

const MODES = { last_letter: 'بآخر حرف', same_letter: 'بحرف واحد' };
function duelStatus(d) {
  if (d.status === 'lobby') return 'بانتظار صديقك';
  if (d.status === 'active') return d.myTurn ? 'دورك الآن' : 'دور خصمك';
  return d.result === 'won' ? 'فزت' : d.result === 'draw' ? 'تعادل' : d.result === 'abandoned' ? 'انسحبت' : 'خسرت';
}
async function renderDuels(path) {
  app.append(topNav(path), h('h1', {}, 'السجال'));
  const rec = await snapshot('duels');
  if (!rec) { missing('سجالاتك'); return; }
  const saved = new Set((await snapshotKeys('duel:')).map((k) => String(k).slice(5)));
  app.append(savedNote(rec), h('p', { class: 'meta' }, 'تقييمك: ' + num(rec.data.rating) + ' · خبرتك: ' + num(rec.data.xp) + '. بدء سجال جديد أو متابعته يحتاج إلى الاتصال.'));
  if (!rec.data.duels.length) { app.append(h('p', { class: 'meta' }, 'لا سجالات بعد.')); return; }
  const ul = h('ul', { class: 'list' });
  rec.data.duels.forEach((d) => {
    const li = h('li', {});
    const label = (d.opponentName ? 'مع ' + d.opponentName : 'دعوة لم تُقبل بعد') + (d.status !== 'lobby' ? ' — ' + num(d.myScore) + ' – ' + num(d.theirScore) : '');
    li.append(avatar(d.opponentName, d.opponentAvatarUrl));
    li.append(saved.has(d.id) ? link('/duels/' + d.id, label, 'title') : h('span', { class: 'title' }, label));
    li.append(h('span', { class: 'meta' }, duelStatus(d) + ' · ' + (MODES[d.mode] || '') + ' · ' + fmtDate(d.updatedAt) + (saved.has(d.id) ? '' : d.status === 'finished' ? ' · أبياته غير محفوظة' : '')));
    ul.append(li);
  });
  app.append(ul);
}
async function renderDuel(path, id) {
  app.append(topNav(path), h('p', {}, link('/duels', '→ كل السجالات')));
  const rec = await snapshot('duel:' + id);
  if (!rec) { app.append(h('h1', {}, 'سجال')); missing('هذا السجال'); return; }
  const d = rec.data;
  const me = d.players[d.viewerSeat]; const other = d.players[1 - d.viewerSeat];
  app.append(h('h1', {}, 'سجال مع ' + (other ? other.name : 'خصم')));
  app.append(savedNote(rec));
  const summary = d.result ? (d.result.winner === null ? 'تعادل' : d.result.winner === d.viewerSeat ? 'فزت' : 'خسرت') : 'انتهى';
  app.append(h('p', { class: 'meta' }, summary + ' · ' + (MODES[d.mode] || '') + ' · ' + (me ? num(me.score) : '') + ' – ' + (other ? num(other.score) : '')));
  if (d.progression) app.append(h('p', { class: 'meta' }, 'التقييم: ' + num(d.progression.ratingBefore) + ' ← ' + num(d.progression.ratingAfter) + ' · +' + num(d.progression.xpEarned) + ' خبرة'));
  const ol = h('ol', { class: 'verses' });
  d.history.slice().reverse().forEach((t) => {
    if (!t.verse) return;
    const li = h('li', { class: 'v' });
    li.append(h('span', { class: 'meta' }, (t.seat === d.viewerSeat ? 'أنت' : (other ? other.name : 'خصمك')) + (t.requiredLetter ? ' · حرف ' + t.requiredLetter : '')));
    li.append(h('span', {}, t.verse.sadr)); if (t.verse.ajuz) li.append(h('span', {}, t.verse.ajuz));
    if (t.verse.corpus) li.append(h('span', { class: 'meta' }, (t.verse.corpus.poetName || 'مجهول القائل') + (t.verse.corpus.poemTitle ? ' — ' + t.verse.corpus.poemTitle : '')));
    ol.append(li);
  });
  app.append(ol);
}

// ---- the library, from the downloaded archive ----
function searchForm(q) {
  const input = h('input', { type: 'search', name: 'q', value: q, placeholder: 'ابحث في الأرشيف المحلي', enterkeyhint: 'search', autocomplete: 'off', 'aria-label': 'ابحث في الأرشيف المحلي' });
  return h('form', { action: '/library', method: 'get', role: 'search', class: 'search' }, input, h('button', { type: 'submit' }, 'ابحث'));
}
function verse(v) { const li = h('li', { class: 'v', id: 'v' + v.position }); li.append(h('span', {}, v.sadr)); if (v.ajuz) li.append(h('span', {}, v.ajuz)); return li; }
const FILTERS = ['era', 'meter', 'rhyme', 'start', 'poet'];

async function renderBrowse(params) {
  const facets = await call('facets', {});
  const poets = facets.poets.slice().sort((a, b) => b.poemCount - a.poemCount);
  const input = h('input', { type: 'search', placeholder: 'ابحث عن شاعر', autocomplete: 'off', 'aria-label': 'ابحث عن شاعر' });
  const list = h('ul', { class: 'list' });
  const draw = () => {
    const f = norm(input.value);
    list.replaceChildren();
    poets.filter((p) => !f || norm(p.nameAr).includes(f)).slice(0, 80).forEach((p) => {
      const li = h('li', {}); li.append(link('/poets/' + p.slug, p.nameAr, 'title'), h('span', { class: 'meta' }, (p.eraName ? p.eraName + ' · ' : '') + num(p.poemCount) + ' قصيدة')); list.append(li);
    });
  };
  input.addEventListener('input', draw); draw();
  const group = (title, items) => { const d = h('details', {}); d.append(h('summary', {}, title)); const ul = h('ul', { class: 'chips' }); items.forEach(([href, text]) => { const li = h('li', {}); li.append(link(href, text)); ul.append(li); }); d.append(ul); return d; };
  app.append(
    group('العصور', facets.eras.map((e) => ['/library?era=' + encodeURIComponent(e.slug), e.nameAr])),
    group('البحور', facets.meters.map((m) => ['/library?meter=' + encodeURIComponent(m.slug), m.nameAr + ' (' + num(m.verseCount) + ')'])),
    group('القوافي', facets.popularRhymes.map((r) => ['/library?rhyme=' + encodeURIComponent(r.letter), r.letter + ' (' + num(r.verseCount) + ')'])),
    h('h2', {}, 'الشعراء'), input, list);
}

async function renderLibrary(path, params, status) {
  const q = (params.get('q') || '').slice(0, 200);
  const page = Math.max(1, Math.min(50, parseInt(params.get('page') || '1', 10) || 1));
  const filters = {}; let hasFilter = false;
  FILTERS.forEach((k) => { const v = params.get(k); if (v) { filters[k] = v.slice(0, 80); hasFilter = true; } });
  app.append(topNav(path), h('h1', {}, 'المكتبة'), searchForm(q));
  if (!norm(q) && !hasFilter) {
    app.append(h('p', { class: 'meta' }, 'اكتب كلمة من بيت لتبحث في ' + num(status.counts.verses) + ' بيت، أو تصفّح الشعراء والبحور.'));
    await renderBrowse(params); return;
  }
  const res = await call('search', Object.assign({ qNorm: norm(q), page, pageSize: PAGE }, filters));
  app.append(h('p', { class: 'meta', 'aria-live': 'polite' }, res.total ? num(res.total) + ' نتيجة' : 'لا نتائج'));
  const ol = h('ol', { class: 'results' });
  res.hits.forEach((hit) => {
    const li = h('li', {});
    const a = link('/poems/' + hit.poemSlug + '#v' + hit.position, '', 'verse-link'); a.append(h('span', {}, hit.sadr)); if (hit.ajuz) a.append(h('span', {}, hit.ajuz));
    li.append(a, h('p', { class: 'meta' }, hit.poetName || 'مجهول القائل', hit.poemTitle ? ' — «' + hit.poemTitle + '»' : ''));
    ol.append(li);
  });
  app.append(ol);
  const nav = h('nav', { class: 'pager', 'aria-label': 'صفحات النتائج' });
  const base = new URLSearchParams(params); base.delete('page');
  const href = (n) => { const u = new URLSearchParams(base); if (n > 1) u.set('page', String(n)); const s = u.toString(); return '/library' + (s ? '?' + s : ''); };
  if (page > 1) nav.append(link(href(page - 1), 'السابق'));
  if (res.hasMore) nav.append(link(href(page + 1), 'التالي'));
  if (nav.childNodes.length) app.append(nav);
}

async function renderArchive(path, params, status) {
  app.append(h('p', { class: 'note' }, 'أنت دون اتصال، وتقرأ من الأرشيف المحفوظ على جهازك.'));
  let m;
  if ((m = path.match(/^\\/poems\\/([a-z0-9-]+)$/u))) {
    const data = await call('poem', { slug: m[1] });
    app.append(topNav('/library'));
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
    app.append(topNav('/library'));
    if (!data) { app.append(h('h1', {}, 'شاعر غير موجود في الأرشيف')); return; }
    app.append(h('h1', {}, data.poet.nameAr), h('p', { class: 'meta' }, num(data.total) + ' قصيدة'));
    const ul = h('ul', { class: 'list' });
    data.poems.forEach((p) => { const li = h('li', {}); li.append(link('/poems/' + p.slug, p.titleAr || p.firstSadr || 'قصيدة', 'title'), h('span', { class: 'meta' }, p.firstSadr + (p.firstAjuz ? ' … ' + p.firstAjuz : ''))); ul.append(li); });
    app.append(ul);
    const pnav = h('nav', { class: 'pager', 'aria-label': 'صفحات القصائد' });
    if (pp > 1) pnav.append(link(path + (pp > 2 ? '?page=' + (pp - 1) : ''), 'السابق'));
    if (data.hasMore) pnav.append(link(path + '?page=' + (pp + 1), 'التالي'));
    if (pnav.childNodes.length) app.append(pnav);
    return;
  }
  await renderLibrary(path, params, status);
}

(async () => {
  try {
    const path = decodeURIComponent(location.pathname);
    const params = new URLSearchParams(location.search);
    const reading = () => { fallback.hidden = true; app.hidden = false; document.getElementById('app-main').classList.add('reading'); };
    let m;
    if (/^\\/feed\\/?$/u.test(path)) { reading(); app.append(h('p', { class: 'note' }, 'أنت دون اتصال.')); await renderFeed('/feed', params); return; }
    if (/^\\/duels\\/?$/u.test(path)) { reading(); app.append(h('p', { class: 'note' }, 'أنت دون اتصال.')); await renderDuels('/duels'); return; }
    if ((m = path.match(/^\\/duels\\/([0-9a-f-]{36})\\/?$/iu))) { reading(); app.append(h('p', { class: 'note' }, 'أنت دون اتصال.')); await renderDuel('/duels', m[1]); return; }
    if (!navigator.storage?.getDirectory) return;
    const status = await call('init', { basePath: '' });
    if (!status.installed || status.damaged) return;
    reading();
    await renderArchive(path, params, status);
  } catch { /* keep the plain offline message */ }
})();`;
}
