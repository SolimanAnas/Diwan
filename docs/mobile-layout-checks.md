# Mobile Library and duel layout checks

- At 320 and 390 CSS pixels, poet rows in the installed archive put the name above the metadata.
  The date and poem count can wrap between groups, without breaking a date or count in the middle.
  The curated Library uses the same metadata formatter.
- At 320 CSS pixels, «المُساجِل» stays on one line with its difficulty dot. Card descriptions
  still wrap normally.
- The bottom Library tab uses an open-book outline. Its label, destination, and active state
  are unchanged. The GitHub Pages footer uses the same outline.

The checks run in the existing Chromium browser suite. The archive layout uses a stub worker
with a short and a long poet name; it doesn't require downloading or changing an archive.

## Compact Home links

Home keeps **دواوين الشعر، مجلس الشعر، درر شعرية** in one RTL row; the Duel card stays full-width below. The new card opens the existing Library poetry collections at `/library#topics`. Home no longer duplicates the separate reading list, and the guest install promotion keeps its installed-app behavior. Browser coverage checks the order, destinations, touch targets and overflow at 320, 390 and 1120 CSS px. The Library illustration test scopes itself to the visible collections panel so streamed markup does not match a second copy.

## Poem reader toolbar

The poem's Save, Share, Recite, Recordings (when available), and Font size controls stay in one RTL row at phone and desktop widths. Each action keeps a 44 CSS-pixel minimum touch target at the tested widths. Font size opens a small panel with the existing decrease/increase controls and remembers the setting after reload. Escape and an outside tap dismiss the panel; the single-verse reader still shows its inline stepper. Curated/archive availability, sharing, saves, recording links and recitation behavior are unchanged.
