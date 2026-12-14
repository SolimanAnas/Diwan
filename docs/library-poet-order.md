# Library poet order

In the web app’s Library, **حسب الشهرة** is an editorial reading list, not a
ranking by poem count or reader analytics. It puts well-known poets such as
المتنبي first and sorts the unfeatured entries alphabetically in Arabic. It
orders only entries that already exist in the selected library.

The curated library and the browser’s installed full archive use the same
[ordering helper](../apps/web/src/lib/library-poet-order.ts). It prefers a canonical
slug and falls back to exact, normalized Arabic aliases for the archive. It does
not merge or hide alias records. The curated **حسب العصر** view keeps a separate
Mu’allaqat section; **حسب الاسم** includes those poets in the main A–Z list.

When editing the editorial list, check aliases against the actual author names.
Do not infer fame from imports, add fabricated engagement figures, or change any
corpus, database, or archive files for this sort.

### Search and alphabetical browsing

The Arabic side index appears in the alphabetical poet view for both the curated library and the installed archive. The search form’s poet options are grouped by initial and restricted to the selected era and meter. Changing either filter clears a poet who cannot match the combination. A shared link to a known poet who does not fit keeps the poet selected with a mismatch label, rather than implying that every poet is being searched.

Normal search tolerates attached or detached conjunction و when the space is supplied explicitly, or when an attached و precedes a likely definite article. Ordinary words such as وطن are not split. A notice explains results returned by the all-words fallback. The «طابق الكلمات كاملة» option requires every search word as a whole word in the verse, without matching poem titles or poet names. A trailing asterisk (`مصر*` or `مصر *`) anchors a word or phrase at the beginning of the verse; a leading asterisk (`*مصر`) anchors it at the end. Position searches do not match word fragments. Arabic spelling folds and diacritic handling still apply. No schema changes, corpus imports, or archive reinstall are required.
