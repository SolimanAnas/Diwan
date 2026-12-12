# Contextual verse glosses

The Ma‘arri and al-Wahidi batch adds 60 notes across «لا خيل عندك تهديها» (46), «أريك الرضا» (10), and «إذا غامرت في شرف مروم» (4), preserving both halves of the live editions.

The classical-excerpts batch covers the publicly visible versions of «عمورية» (13), «أراك عصي الدمع» (9), and «البردة» (9), with original Arabic glosses and links to verse and lexical references. It does not publish the longer corpus versions.

Diwan marks selected difficult words and phrases in the curated poem and standalone verse readers. Activating a marked expression opens a short Arabic meaning in the same verse, with a reference. Unannotated verses, search previews, and the downloadable archive keep their existing rendering. This release adds no tables, migrations, external lookup, or writes at reading time.

## Adding an entry

1. Use the poem slug and both hemistichs from Diwan's displayed edition. Do not import a verse from a different edition by order or title.
2. Select the shortest complete expression that carries the sense. For an idiom, use the entire phrase. Record its surface form, its half, a display headword, and a short original Arabic explanation of the intended sense.
3. Cite the relevant entry or passage of a classical dictionary or commentary, not a competitor's glossary. If the sense is uncertain, record the alternatives in the editorial review and leave the annotation unpublished until resolved.
4. Add the entry to `apps/web/src/lib/verse-glossary.ts` or the Mu‘allaqat batch in `verse-glossary-muallaqat.ts`. The match ignores vocalization and redundant spacing, not letters or the other half of the verse. If the text changes, check it against the source again before attaching the note to the new version.
5. In the browser, read both halves, open the note with touch and keyboard, and ensure short phrases and all diacritics remain intact. Check normal and large text and both themes.

The first batch is a deliberate subset of two poems: «قفا نبك من ذكرى حبيب ومنزل» and «حكّم سيوفك في رقاب العذّل». Expand by poem, with editorial review; do not present a dictionary's general sense as a contextual interpretation.

The second batch adds 41 meanings for selected opening verses of the Mu‘allaqat of Zuhayr, Labid, and Antarah. Both hemistichs were matched against the existing repository text and the live readers.

## Generate a batch for editorial review

Run from the repository root after the normal dependency install:

```bash
pnpm --filter @workspace/db exec tsx ../../apps/web/src/scripts/build-glossary-queue.ts > /tmp/diwan-glossary-queue.json
```

Despite the workspace package used to run `tsx`, this command does not import a database client. It reads only checked-in corpus and glossary files. It considers full verses from poems with published and verified flags in the repository (not a count of live or downloaded archive data). It groups repeated Arabic forms, leaves both hemistichs intact, and surfaces existing source-linked notes as possible precedents, never as automatically approved meanings.

- `--limit 200`: cap the number of groups returned.
- `--min-poems 2` and `--skip-common 180`: tune recurrence and common-word filtering. These are rough editorial filters, not a difficulty classifier.
- `--term-file /absolute/path/terms.json`: use a JSON list of words and phrases from a source approved for this use. In this mode the recurrence and common-word filters are skipped.

Use up to four examples from different poems to decide whether a meaning can be reused. Check a classical reference and the exact verse before adding an entry. This step saves locating passages and finding earlier notes. It does **not** generate definitions, guess the sense, write production files, publish, or access the database. Do not populate the term list from a site that has not granted the necessary permission.

The first queue-driven batch includes 35 notes in 34 poems. It deliberately excludes homographs that use a different sense, such as «سارية» used as a personal name, and «العجّاج» used as a poet’s name.

Imru’ al-Qays’s Mu‘allaqa is the first full-poem batch: at least one sourced word or phrase in all 77 verses of the Diwan edition (114 notes total). The expanded notes are in `apps/web/src/lib/verse-glossary-imru.ts`. Verse context is keyed to the Diwan edition; citation page numbers refer to the commentary, whose verse order and readings can differ.

The next full-poem batch covers all 120 verses of Tarafa and all 62 verses of Zuhayr in Diwan’s editions. In addition to al-Zawzani, the Tarafa notes reference alternate classical commentaries for readings absent from his version. Both halves of every annotated verse were checked against the live edition and the checked-in corpus.

The next batch covers all 75 verses of Antarah and all 88 verses of Labid in Diwan’s editions. The notes use the classical nine-poem commentary and glosses from al-Zawzani and al-Khalil where the readings differ.

The ten-poem collection is covered with at least one source-linked word or phrase in each of its 769 verses in Diwan: Imru’ al-Qays (77), Tarafa (120), Zuhayr (62), Antarah (75), Labid (88), al-Nabigha (50), Abid (46), Amr ibn Kulthum (103), al-Harith (82), and al-A‘sha (66). The last five use the classical nine-poem commentary, al-Tibrizi, al-Zawzani, and Lisan al-Arab. The totals are for these editions and do not mean every difficult word is glossed. They do not count other poems or the archive.

The first al-Mutanabbi batch covers 121 verses across six live readers: «واحرّ قلباه» (18), «على قدر أهل العزم» (13), «أرق على أرق» (25), «بم التعلل» (25), «عيد بأية حال» (30), and «صحب الناس قبلنا» (10). The notes use al-Wahidi’s commentary and are anchored to both halves of each live verse. The first two pages currently serve shorter editions than the checked-in corpus. These counts reflect the live reader, not the full historical texts or a production corpus import.

The next excerpt batch adds 62 contextual glosses across al-Buhturi’s «صنت نفسي» (43), Ibn Zaydun’s «أضحى التنائي» (11), and al-Shabbi’s «إرادة الحياة» (8). It matches both hemistichs of each verse in the public editions to the existing corpus and links to the Abu Dhabi Arabic Poetry Encyclopedia or, for جِبْس, to Ibn Manzur. This adds annotations only; it does not publish the longer corpus editions or change any verse text.

The elegies batch adds 141 original notes to the public editions of Ibn al-Rumi’s «بكاؤكما يشفي» (41), al-Khansa’s «قذى بعينك» (36), and al-Ma‘arri’s «غير مجد في ملتي» (64), without editing the underlying verses. It uses the Arabic Poetry Encyclopedia and the historical edition of al-Khansa’s dīwān, with direct lexical references for uncommon words such as الحوباء، الجاديّ، البوّ، and الدسيعة.

The Hatim and Ka‘b batch adds 78 original glosses: all 20 public verses in «أماوي قد طال التجنب والهجر» and 58 additional verses in «بانت سعاد». The existing «غداة البين» note in the second verse of «بانت سعاد» remains intact, bringing that reader to 59 annotated verses. The notes cite Ibn Hisham’s historical commentary and the Arabic Poetry Encyclopedia or a printed edition of Hatim. Nothing in the underlying verse text or edition was changed.

The next batch adds 105 original contextual notes: «لامية العرب» (69), Abu Nuwas’s «دع عنك لومي» (12), and Abu al-Atahiyah’s «الدهر ذو دول» (24). Notes bind to both hemistichs in Diwan’s current editions and cite the historical Lamiyya commentaries or poetry editions. It does not change the poems, their displayed attribution, or the underlying corpus.

This batch adds 90 original contextual meanings: Ibn al-Farid’s «قلبي يحدثني» (51), Bashshar ibn Burd’s «دعاك الحب بالشعب» (27), and «ولمّا قسا قلبي» (12), using Diwan’s existing attribution. The references include the commentators al-Burini and al-Nabulsi, al-Umari’s literary witness, Ibn Ashur’s edition, and the Arabic Poetry Encyclopedia. The notes match both halves of the publicly displayed verses without changing the text, attribution, or corpus.

The language and teaching batch adds 84 original meanings: 18 in Hafiz Ibrahim’s public language poem (displayed as «ولدتُ ولمّا لم أجد لعرائسي») and 66 in Ahmad Shawqi’s «قم للمعلم». The notes reference the Egyptian poets’ editions in the Arabic Poetry Encyclopedia. The count reflects Diwan’s currently displayed editions, not other versions.

Editorial hold: «غريب بأرض المغربين أسير» is not included. Diwan displays it under Ibn Hamdis, while [Ibn Bassam’s الذخيرة, pp. 60–62](https://ablibrary.net/book_content/b/13448/61?lang=ar) attributes this sequence to al-Mu‘tamid and distinguishes Ibn Hamdis’s response. Resolve the source attribution independently before annotating it; no verse or attribution was changed in this batch.

The farewells and longing batch adds 46 original contextual meanings: Jarir’s «بان الخليط» (8), Ibn Khafaja’s «أجبت وقد نادى الغرام» (10), and Ibn Nubata’s «أجبت منادي الحب» (28). The notes use the public reader’s verse pairs and cite printed or digitized witnesses of each poem. Counts apply to the displayed editions; no underlying text or attribution has changed.
