# Corpus and rights

## Policy

1. **Every item records its source, rights status, and attribution
   confidence.** Verified items also record when they were checked, and how.
2. **Production uses no dataset or edition with non-commercial, unclear, or
   incompatible rights.** For example, the Ashaar dataset's README restricts it
   to non-commercial research, so it is not used.
3. **Text is copied only from public-domain sources, or under a licence
   agreement.** A source published under terms that restrict reuse (such as
   CC BY-SA transcriptions on Wikisource) is used **only as a verification
   reference**. The stored wording is our own editorial transcription
   (`text_origin = editorial_transcription`), and its diacritics are editorial.
4. **Nothing is published with `unknown` rights.** This is enforced by the
   importer and by a database constraint.
5. **Contemporary poetry still under copyright** enters only with a licence
   from the rights holder.
6. **Never guess.** A verse whose attribution could not be confirmed stays out
   of the seed. If it is ever imported, it carries `disputed` or `attributed`
   with its sources. For example, «غير مجدٍ في ملتي واعتقادي» was left out of
   the seed: no pinned reference page could be found for it, and the search
   results checked gave conflicting attributions.

## The current seed

`packages/db/seed/corpus/classical-seed.json` holds 165 verses from 17 poems by
15 poets. They span the Jahili, Umayyad, Abbasid, Andalusian, Mamluk and modern
eras.

The first 70 verses were the Milestone 2 seed. Another 95 were added during
Milestone 4 from the **same poems and the same pinned reference revisions**,
chosen so that verses open with the letters duels need most (م، ل، ن، ر، د،
ب…), which lets the practice opponent answer instead of passing. They follow
the rules below; they are in source order without line numbers, and each
poem's editorial note says so. Verses with doubtful readings on the reference
were left out rather than guessed.

**How the seed was checked**

- Every verse was compared word for word with a reference page, pinned to its
  revision id (`oldid`), on 2026-12-01. The references are ar.wikisource.org,
  or ar.wikipedia.org for شوقي.
- The stored wording is ours (`text_origin = editorial_transcription`), and so
  are the diacritics.
- Where readings differ, the word is left unvowelled rather than guessed (for
  example حين in ابن زيدون).

**What the check changed or excluded**

- My wording was corrected where the reference differed: «أركانا» (جرير),
  «لنازلة» (الشافعي), «سألوا» (حافظ إبراهيم).
- Spelling conventions and evident transcription errors in a reference are
  kept out, and noted in the poem's editorial note: «سلوا» (the reference has
  «سلو»), «جفوني» (the reference has «جفوفي»).
- Verses that could not be found in a reference were left out:
  - two verses commonly quoted from عنترة's معلقة («ولقد ذكرتك…» and «فوددت تقبيل
    السيوف…»), which are not in the reference's text of the poem;
  - a verse of لبيد that was not in the page checked;
  - كعب بن زهير's «بانت سعاد», for which no reference page was found.

**What is recorded about each verse**

- Line numbers are recorded only for opening verses, counted from the top of
  the reference. Later verses keep their order but have no number, because a
  manual count deep into a long poem is not reliable.
- «دع الأيام تفعل ما تشاء» is marked منسوب (`attributed`). The reference
  attributes it to الشافعي without comment, but the diwan ascribed to him is a
  later compilation.
- Meters come from editorial scansion, except for شوقي, where the reference
  states the meter. The editorial notes say which.

**Still to do (needs an editor with the editions)**

- Cite a print edition for each poem.
- Add meter patterns with citations.
- Proofread the diacritics.

Public-domain reasoning:

- Pre-Islamic, Umayyad, Abbasid, Andalusian and Mamluk poets are in the public
  domain everywhere.
- أحمد شوقي (d. 1932), حافظ إبراهيم (d. 1932) and أبو القاسم الشابي (d. 1934) are in the public domain
  under life+50 and life+70 terms. Re-check before launching in any
  jurisdiction with a longer term.

## Import format

One JSON file per collection in `packages/db/seed/corpus/`. Parsing rejects
unknown keys, so typos cannot silently drop data. The site is built from these files: follow
"Changing the library" in `architecture.md` after editing one, and add a new file to
`packages/db/src/library.ts`.

```jsonc
{
  "sources": [
    {
      "key": "kebab-case-key",
      "kind": "print_edition | manuscript | digital_reference | license_agreement",
      "title": "…",
      "url": "https://…",
      "revision": "…",
      "accessedOn": "YYYY-MM-DD",
      "license": "…",
      "rightsStatus": "public_domain | licensed | unknown",
      "notes": "…",
    },
  ],
  "poets": [
    {
      "key": "…",
      "slug": "…",
      "nameAr": "…",
      "fullNameAr": "…",
      "era": "abbasid",
      "birthYearAh": 303,
      "deathYearAh": 354,
      "birthYearCe": 915,
      "deathYearCe": 965,
    },
  ],
  "poems": [
    {
      "key": "…",
      "poet": "poet-key (omit if unknown)",
      "titleAr": "…",
      "form": "classical | tafila | other",
      "meter": "tawil",
      "rhymeLetter": "م",
      "completeness": "complete | excerpt",
      "source": "source-key",
      "sourceLocator": "…",
      "textOrigin": "source_transcription | editorial_transcription",
      "rightsStatus": "public_domain | licensed | unknown",
      "rightsNote": "…",
      "attributionConfidence": "established | attributed | disputed | unknown",
      "verification": { "status": "verified", "date": "YYYY-MM-DD", "note": "how it was checked" },
      "editorialNote": "…",
      "publish": true,
      "verses": [{ "sadr": "…", "ajuz": "…", "sourceLine": 1 }],
    },
  ],
}
```

`pnpm db:seed` refuses any file that fails these policy checks:

- Unknown or duplicate keys.
- Publishing a poem with unknown rights.
- Copying text from a source whose own text is not public domain, unless it is
  a licence agreement.
- A verified poem without a date, a note, and a citable source.
- A classical verse missing a hemistich.
- A duplicate verse.

Import is idempotent: it upserts by key.

**Verse ids stay stable across re-imports**, so links, saved verses and future
posts keep pointing at the right verse:

- A re-imported verse keeps the id of the existing verse with the same
  normalised text.
- Failing that, it keeps the id of the verse at the same position, treated as
  a correction of it.
- Only verses that are truly gone are removed.

Each poem's `slug` (its URL) defaults to its key. Keep it stable once
published. The rhyme letter is stored as written, so a hamza رويّ stays «ء».
Letter equivalences belong to the duel rules, not to the data.

## Reporting and takedowns

- **Reporting errors.** Every poem and verse page has «بلّغ عن خطأ».
  - Signed-in readers choose a reason: wrong attribution, wording or
    diacritics, details (meter, rhyme, era, title, order), copyright, or
    other.
  - They can add a suggested correction and an https reference link.
  - Reports are rate-limited (10 per reader per hour), duplicate-aware, and
    written to `audit_events`.
- **Takedown requests.** Rights holders use `/about/takedown`.
  - No account is needed.
  - Requests are limited per email address (3 a day), per visitor (5 an
    hour, only where the platform supplies a trustworthy IP, i.e. on
    Vercel) and for everyone together (30 an hour). A honeypot field filters
    bots.
  - The global cap means many senders together can still close the form for
    an hour. Every refusal therefore gives the support address, so a real
    rights holder always has a way to reach us.
  - Personal data stays in `takedown_requests`; it is never copied into the
    audit log.
- **The moderation queue.** Moderators (granted with `pnpm db:role`) work
  through both lists at `/moderation`.
  - Closing an item requires a note, which goes into the audit log.
  - The page is a 404 for everyone else.
  - Correcting the corpus itself is still an editorial change to the seed
    file, followed by a re-import.

## Extended archive import (`scrapper_2`)

The 1M+ classical archive (`scrapper/scrapper_2/poets`) is kept out of Git via
`.gitignore` (`scrapper/`) and imported directly into PostgreSQL (`sources`,
`poets`, `poems`, and `verses`) under `import_key = 'scrapper2-classical-archive'`:

```powershell
pnpm --filter @workspace/db import:scrapper2
```

- `apps/web` serves all archive poems and verses directly from PostgreSQL (`DATABASE_URL`); the raw `.txt` files are never read at runtime and are not needed in the repository or production web container.
- Imported archive poems are marked `rights_status = 'public_domain'`, `attribution_confidence = 'attributed'`, and `verification_status = 'unreviewed'` so they stay clearly distinct from editorially verified seed verses.
- For separate production databases, run `pnpm --filter @workspace/db import:scrapper2` against the target `DATABASE_URL` or transfer via `pg_dump` / `pg_restore`.
- `apps/pages` (the static edition) builds only from `packages/db/seed/corpus/*.json` and does not include the `scrapper_2` archive in its build. The archive is offered separately as an opt-in offline download (`diwan.db.gz`, see `docs/static-edition.md`).
- **Owner decision (2026-12-04):** the archive is published as-is for now, including in the public offline download, **before the source and terms of the scraped transcriptions have been reviewed** against policy rule 3. The archive's poets are classical or modern poets who died before 1956 (2 modern poets have no recorded death year). The source review is still pending and should be recorded here once done.

### What readers see

The reader calls the full archive «الأرشيف الكامل», not by its internal import
label. «موثّق في ديوان» means a text appears in the library or full archive. An
exact normalized text match can display this badge in Majlis without endorsing
a poster's different attribution; differing catalog attributions are shown as
such. Editorial verification, moderation, rights, and duel eligibility are
unchanged. Exact Majlis matches are looked up in one read-only query per batch.

### Direct Majlis moderation

Signed-in accounts with the application's `admin` role act on posts from the
post's menu. Every action needs a reason, is written to the audit log, and
(except hiding) tells the author what the team did:

- **Hide** (أخفِ المنشور): out of sight, with a private reason.
- **Remove** (أزِل المنشور): taken down for breaking the rules; the author is
  told why.
- **Redact** (احذف جزءًا منه): chosen pictures and/or the caption are removed
  while the poetry or recording stays. Staff never rewrite a reader's words,
  they can only take parts away. The post then shows «عدّلته إدارة ديوان», and
  a removed caption is kept in the private audit log. A thought is all text, so
  it is hidden or removed instead.
- **Delete permanently** (احذف نهائيًا): for legal reasons only, such as a
  takedown or unlawful content, and confirmed by typing «احذف». The text,
  pictures, poll and recording are erased and nothing of them is kept; the post
  stays as an empty, invisible placeholder so replies keep their thread.

The review page lists hidden and removed posts, and an admin can restore any of
them, including older hidden posts without a recorded reason. Permanently
deleted posts cannot be restored. A public attribution correction can be
updated or withdrawn without editing the author's words. Withdrawal hides the
correction from readers and appends a private audit event rather than deleting
the older entry. The UI does not grant roles. No schema migration is needed for
these controls.

### Confirming a library verse in bot practice

When a complete recitation differs only slightly from a verified library verse, a
player can explicitly use the library’s text before sending. The server checks
the original draft against the suggested verse again, including the required
letter and repeat rules. An accepted library verse counts for two points; keeping
an unverified draft still counts for one if accepted. This does not change
head-to-head matches, previously scored turns, or corpus verification.

### Editing a quoted verse in Majlis

The author can edit both halves of a quoted verse from the post menu. A caption-only edit leaves the source alone. When the verse is replaced, the server matches the new text and clears the prior source and any publisher attribution; a new source is linked only when the matcher can verify it. Public editorial corrections lock the affected verse text, but not its caption or image. Library poem recordings and the underlying corpus are not modified.

### Library attribution on Majlis posts

A source selected from the Library or an exact whole-verse match shows one gold
«النص موثّق» line with links to the poet and verse or poem. No competing
publisher claim or duplicate correction note is shown in that case; recorded
corrections remain in the moderation audit. For competing attributions, the app
links to the matching text without choosing a poet. An opt-in installed archive
can supply the same links, including for older posts; devices without that
archive only get server-held Library matches. Approximate matches never receive
the seal unless the whole verse matches. This performs no database write or
archive download.

From a Majlis post’s menu, an admin can use «صحّح النسبة» to attach a
published Library verse by choosing an exact match from the source search.
Admins can narrow the results by poet, title, or verse text. Diwan rechecks
the full text when the choice is saved. The source override and
private reason are saved in the existing moderation audit, not in the
author’s original post. An admin can replace or withdraw the override.
Archive-only matches are read automatically on devices with the archive
installed; manual source linking currently verifies against the server Library.
