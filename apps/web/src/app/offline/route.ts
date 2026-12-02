import { getBrand } from '@workspace/brand';

// A standalone page (outside the layout, so it holds no viewer's details),
// stored by the service worker and shown when a page cannot load offline.
export const dynamic = 'force-static';

function escape(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

export function GET() {
  const brand = getBrand();
  const { light, dark } = brand.colors;
  const name = escape(brand.name);
  const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<title>لا اتصال – ${name}</title>
<style>
  :root { color-scheme: light dark; --paper: ${light.paper}; --ink: ${light.ink}; --soft: ${light.inkSoft}; --rubric: ${light.rubric}; --line: ${light.line}; }
  @media (prefers-color-scheme: dark) { :root { --paper: ${dark.paper}; --ink: ${dark.ink}; --soft: ${dark.inkSoft}; --rubric: ${dark.rubric}; --line: ${dark.line}; } }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100dvh; display: grid; place-items: center; padding: 24px 16px; background: var(--paper); color: var(--ink); font-family: 'IBM Plex Sans Arabic', system-ui, sans-serif; line-height: 1.8; text-align: center; }
  main { max-width: 26rem; }
  .verse { font-family: 'Amiri', 'Noto Naskh Arabic', serif; font-size: 1.6rem; line-height: 2; margin: 0 0 1.5rem; }
  .verse span { display: block; }
  .mark { width: .5rem; height: .5rem; background: var(--rubric); transform: rotate(45deg); margin: .25rem auto; }
  h1 { font-size: 1.15rem; margin: 0 0 .25rem; }
  p { color: var(--soft); margin: 0 0 1.5rem; }
  button { font: inherit; min-height: 44px; padding: 0 1.25rem; border-radius: .75rem; border: 1px solid var(--ink); background: var(--ink); color: var(--paper); cursor: pointer; }
  button:focus-visible { outline: 2px solid var(--rubric); outline-offset: 2px; }
</style>
</head>
<body>
<main>
  <p class="verse"><span>وما الدهرُ إلا من رواةِ قلائدي</span><span class="mark" aria-hidden="true"></span><span>إذا قلتُ شعرًا أصبحَ الدهرُ منشدا</span></p>
  <h1>لا اتصال بالإنترنت</h1>
  <p>${name} يحتاج إلى الاتصال ليعرض الأبيات والسجال. أعد المحاولة حين يعود الاتصال.</p>
  <button type="button" onclick="location.reload()">أعد المحاولة</button>
</main>
</body>
</html>`;
  return new Response(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' },
  });
}
