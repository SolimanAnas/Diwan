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
