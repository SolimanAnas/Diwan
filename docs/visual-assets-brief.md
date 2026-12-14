# Visual assets brief (for AI image generation)

Two assets are missing from the app. Everything else (brand icons, the UI icon
sprite `apps/web/public/brand/ui-icons.png`, the rank badges
`apps/web/public/brand/rank-badges.png`) already exists and should not be redone.

General rules for every prompt below:

- **No text, letters or numbers in the image.** Image models garble Arabic
  script. The app draws all names, titles and the brand name itself, crisply.
- **Palette** (from `packages/brand/src/config.ts`): ink navy `#17203A`, paper
  `#F3F4F8`, rubric red `#A3352B`, gilt gold `#836720` (bright gold `#D9BC6E`
  in dark mode), surface white `#FFFFFF`, night navy `#0E1322`.
- **World**: a classical Arabic poetry gathering (مجلس): manuscript paper,
  rubrication (red diamond marks between hemistichs), gilt seals, arabesque
  geometry. Calm and literary, not fantasy or casino.
- **Never**: human faces or figures, real poets' portraits, religious symbols,
  flags, military insignia, swords crossed over shields as a central motif
  (the rank badges already use swords once), lens flares, glossy 3D plastic.
- Deliver PNG at the stated size. Put finished files where listed, then tell
  me and I will wire them in (sprite map, meta tags, alt text).

---

## 1. Social share card (link preview)

**Why:** sharing a page today shows a blank or generic preview on WhatsApp, X,
Telegram and iMessage. The app will draw the brand name «مجلس», the tagline and
(for verse pages) the verse itself on top of this background, so the image is
background art only.

- **File:** `apps/web/public/brand/og-background.png` (copy also to `apps/pages/public/brand/`)
- **Size:** 1200 × 630 px, no transparency
- **Composition:** the central 70% (about 840 × 440 px) must stay calm and
  low-detail, because text goes there. Ornament lives at the edges and corners.

**Prompt:**

> A wide 1200x630 background for a classical Arabic poetry app. Deep navy
> (#17203A) field with very subtle paper-grain texture. A thin, elegant gold
> (#C9A54E) double-line frame inset from the edges, with small arabesque
> geometric corner ornaments in gold. In the far left and far right margins,
> faint tone-on-tone Islamic geometric star pattern, barely visible. One small
> rubric-red (#A3352B) diamond centered near the bottom edge. The entire
> center is empty, smooth navy, reserved for text. Flat, refined, editorial,
> like the cover of a fine manuscript edition. No text, no letters, no
> calligraphy, no people, no 3D, no glow.

**Variant to generate as well (optional):** the same layout on warm paper
(`#F3F4F8` with faint parchment grain) with navy and gold ornament, for a light
version: `og-background-light.png`.

---

## 2. Duel achievement medals (sprite sheet)

**Why:** the profile «سجالات» tab lists achievements as plain text. These seven
unlock during duels (`apps/web/src/lib/duels/achievements.ts`). They should feel
like smaller siblings of the existing rank badges: same ornate gilt craft, but
round medals, and without the text ribbon (the app shows the title beside
each medal).

- **File:** `apps/web/public/brand/achievement-medals.png`
- **Size:** 1792 × 256 px: **seven 256 × 256 cells in one row**, in the order
  below, each medal centered with about 16 px clear margin
- **Background:** transparent
- Must read clearly at 40 px (that is how small they appear on phones): one
  bold central emblem per medal, strong silhouette, no fine detail inside.

**Shared style prompt (prefix every medal with this):**

> A single round ornate medal, game-achievement style matching a classical
> Arabic manuscript theme: polished gold rim with a fine arabesque engraving,
> an inner enamel disc, one bold central emblem in gold relief, soft studio
> lighting, transparent background, centered, no text, no letters, no numbers,
> no ribbon, no people.

| #   | Key           | Title (shown by the app) | Enamel colour                           | Central emblem                                                                                     |
| --- | ------------- | ------------------------ | --------------------------------------- | -------------------------------------------------------------------------------------------------- |
| 1   | `first_win`   | أول انتصار               | deep green                              | a single quill pen crossing a small laurel sprig                                                   |
| 2   | `streak_3`    | ثلاثية متتالية           | royal blue                              | three small gold diamonds in a row, like rubric marks                                              |
| 3   | `streak_5`    | خماسية متتالية           | deep blue with a brighter gold rim      | five small gold diamonds arranged in an arc, under a tiny star                                     |
| 4   | `ranked_10`   | منافس متمرّس              | burgundy                                | an open book with a small hourglass in front of it                                                 |
| 5   | `rank_knight` | فارس القافية             | rubric red (#A3352B)                    | a stylised horse head in profile, made of flowing calligraphic-looking strokes (no actual letters) |
| 6   | `rank_prince` | أمير الشعر               | royal purple                            | a small crown resting on a closed book                                                             |
| 7   | `rank_legend` | أسطورة الديوان           | midnight navy with a gold starburst rim | an eight-pointed star (khatam) radiating light over an open book                                   |

**Tip for consistency:** generate the seven medals in one image if the model
allows ("a row of seven medals, left to right: ..."), or generate medal 1
first and use it as a style reference for the other six.

---

## Not needed (and why)

- **PWA install screenshots** (shown in the Android install sheet): these
  should be real screenshots of the app, not generated art. I can capture them
  with the existing screenshot tooling at 1080 × 1920 and 1920 × 1080 when you
  want them.
- **Empty-state illustrations:** the app's style deliberately uses typography
  and the rubric diamond instead of pictures; illustrations would dilute it.
- **More icons:** the existing UI icon sprite covers the interface.

## Public link previews

The hosted web app uses the supplied one-phone artwork as its default social
card (1200 × 630 JPEG). Next.js serves it at `/opengraph-image.jpg`; public pages
reference this card in Open Graph and large Twitter/X previews.
