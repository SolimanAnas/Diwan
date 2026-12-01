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

`packages/db/seed/corpus/classical-seed.json` holds 8 verses by 7 poets.

- Each verse was checked against a pinned reference revision on
  ar.wikisource.org, or, for شوقي, against ar.wikipedia.org on 2026-11-30.
- Meters come from editorial scansion, except where the reference states one;
  the editorial notes say which.
- Line numbers are recorded only where the reference made them certain.
- **Planned in the editorial pass (M2):** cite a print edition for each poem,
  and add meter patterns with citations.

Public-domain reasoning:

- Pre-Islamic and Abbasid poets are in the public domain everywhere.
- أحمد شوقي (d. 1932) and أبو القاسم الشابي (d. 1934) are in the public domain
  under life+50 and life+70 terms. Re-check before launching in any
  jurisdiction with a longer term.

## Import format

One JSON file per collection in `packages/db/seed/corpus/`. Parsing rejects
unknown keys, so typos cannot silently drop data.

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

Import is idempotent: it upserts by key, and a poem's verses are replaced when
the poem is re-imported.

## Reporting and takedowns

The schema is in place now: `reports` (including `wrong_attribution` and
`copyright`), `moderation_actions`, `takedown_requests`, and `audit_events`.
The reporting interface and the moderation queue arrive with the library and
social milestones.
