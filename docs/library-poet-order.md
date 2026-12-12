# Library poet order

In the web app’s Library, **حسب الشهرة** is an editorial reading list, not a
ranking by poem count or reader analytics. It puts well-known poets such as
المتنبي first and sorts the unfeatured entries alphabetically in Arabic. It
orders only entries that already exist in the selected library.

The curated library and the browser’s installed full archive use the same
[ordering helper](../apps/web/src/lib/library-poet-order.ts). It prefers a canonical
slug and falls back to exact, normalized Arabic aliases for the archive. It does
not merge or hide alias records. **حسب العصر** and **حسب الاسم** keep their existing
sections, including the separate Mu’allaqat group in the curated view.

When editing the editorial list, check aliases against the actual author names.
Do not infer fame from imports, add fabricated engagement figures, or change any
corpus, database, or archive files for this sort.
