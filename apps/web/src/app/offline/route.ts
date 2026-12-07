import { getBrand } from '@workspace/brand';
import { offlineReaderScript } from '@/lib/offline-reader';

// A standalone page (outside the layout, so it holds no viewer's details),
// stored by the service worker and shown when a page cannot load offline.
export const dynamic = 'force-static';

function escape(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

export function GET() {
  const brand = getBrand();
  const { warm, light, dark } = brand.themes;
  const name = escape(brand.name);
  const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<title>لا اتصال – ${name}</title>
<style>
  :root { color-scheme: light; --paper: ${warm.paper}; --ink: ${warm.ink}; --soft: ${warm.inkSoft}; --rubric: ${warm.rubric}; --line: ${warm.line}; }
  :root[data-theme="light"] { --paper: ${light.paper}; --ink: ${light.ink}; --soft: ${light.inkSoft}; --rubric: ${light.rubric}; --line: ${light.line}; }
  :root[data-theme="dark"] { color-scheme: dark; --paper: ${dark.paper}; --ink: ${dark.ink}; --soft: ${dark.inkSoft}; --rubric: ${dark.rubric}; --line: ${dark.line}; }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100dvh; display: grid; place-items: center; padding: 24px 16px; background: var(--paper); color: var(--ink); font-family: 'IBM Plex Sans Arabic', system-ui, sans-serif; line-height: 1.8; text-align: center; }
  main { max-width: 26rem; }
  .verse { font-family: 'Amiri', 'Noto Naskh Arabic', serif; font-size: 1.6rem; line-height: 2; margin: 0 0 1.5rem; }
  .verse span { display: block; }
  .mark { width: .5rem; height: .5rem; background: var(--rubric); transform: rotate(45deg); margin: .25rem auto; }
  h1 { font-size: 1.15rem; margin: 0 0 .25rem; }
  p { color: var(--soft); margin: 0 0 1.5rem; }
  button { font: inherit; min-height: 44px; padding: 0 1.25rem; border-radius: .75rem; border: 1px solid var(--ink); background: var(--ink); color: var(--paper); cursor: pointer; }
  main.reading { max-width: 40rem; text-align: start; }
  #reader[hidden], #fallback[hidden] { display: none; }
  #reader h1 { font-family: 'Amiri', 'Noto Naskh Arabic', serif; font-size: 1.8rem; }
  #reader a { color: var(--ink); }
  .note, .meta { color: var(--soft); font-size: .9rem; margin: 0 0 .5rem; }
  .search { display: flex; gap: .5rem; margin: 0 0 1rem; }
  .search input { flex: 1; min-width: 0; min-height: 44px; padding: 0 .75rem; font: inherit; border: 1px solid var(--line); border-radius: .75rem; background: transparent; color: var(--ink); }
  #reader ol, #reader ul { list-style: none; margin: 0; padding: 0; }
  .results > li, .list > li { padding: 1rem 0; border-bottom: 1px solid var(--line); }
  .verses .v, .verse-link { display: block; font-family: 'Amiri', 'Noto Naskh Arabic', serif; font-size: 1.5rem; line-height: 2; padding: .5rem 0; text-decoration: none; }
  .verses .v span, .verse-link span { display: block; }
  .verses .v span:last-child, .verse-link span:last-child { padding-inline-start: 2rem; }
  .title { font-family: 'Amiri', 'Noto Naskh Arabic', serif; font-size: 1.3rem; text-decoration: none; display: block; }
  .pager { display: flex; justify-content: space-between; margin-top: 1rem; }
  button:focus-visible { outline: 2px solid var(--rubric); outline-offset: 2px; }
</style>
<script>try{var t=localStorage.getItem('appearance.theme'),d=t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=d?'dark':t==='light'?'light':'warm'}catch(e){}</script>
</head>
<body>
<main id="app-main">
  <div id="reader" hidden></div>
  <div id="fallback">
  <p class="verse"><span>وما الدهرُ إلا من رواةِ قلائدي</span><span class="mark" aria-hidden="true"></span><span>إذا قلتُ شعرًا أصبحَ الدهرُ منشدا</span></p>
  <h1>لا اتصال بالإنترنت</h1>
  <p>${name} يحتاج إلى الاتصال ليعرض الأبيات والسجال. أعد المحاولة حين يعود الاتصال.</p>
  <button type="button" onclick="location.reload()">أعد المحاولة</button>
  </div>
</main>
<script type="module">
${offlineReaderScript()}
</script>
</body>
</html>`;
  return new Response(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' },
  });
}
