# Contextual verse glosses

Diwan marks selected difficult words and phrases in the curated poem and standalone verse readers. Activating a marked expression opens a short Arabic meaning in the same verse, with a reference. Unannotated verses, search previews, and the downloadable archive keep their existing rendering. This release adds no tables, migrations, external lookup, or writes at reading time.

## Adding an entry

1. Use the poem slug and both hemistichs from Diwan's displayed edition. Do not import a verse from a different edition by order or title.
2. Select the shortest complete expression that carries the sense. For an idiom, use the entire phrase. Record its surface form, its half, a display headword, and a short original Arabic explanation of the intended sense.
3. Cite the relevant entry or passage of a classical dictionary or commentary, not a competitor's glossary. If the sense is uncertain, record the alternatives in the editorial review and leave the annotation unpublished until resolved.
4. Add the entry to `apps/web/src/lib/verse-glossary.ts` or the Mu‘allaqat batch in `verse-glossary-muallaqat.ts`. The match ignores vocalization and redundant spacing, not letters or the other half of the verse. If the text changes, check it against the source again before attaching the note to the new version.
5. In the browser, read both halves, open the note with touch and keyboard, and ensure short phrases and all diacritics remain intact. Check normal and large text and both themes.

The first batch is a deliberate subset of two poems: «قفا نبك من ذكرى حبيب ومنزل» and «حكّم سيوفك في رقاب العذّل». Expand by poem, with editorial review; do not present a dictionary's general sense as a contextual interpretation.

The second batch adds 41 meanings for selected opening verses of the Mu‘allaqat of Zuhayr, Labid, and Antarah. Both hemistichs were matched against the existing repository text and the live readers.
