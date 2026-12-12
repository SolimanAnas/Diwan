# Diwan to-do

## Library: complete the production rollout of PR #25

- [ ] Publish the content from [PR #25](https://github.com/SolimanAnas/Diwan/pull/25), including **نونية القحطاني** (opening: «يا منزل الآيات والفرقان», 686 verses).
  - The merged PR put the text and search aliases in Git. Its description says the import ran locally, not in production. The aliases can only return poems with published database records.
  - Public check on 2026-12-12: none of the **15 new poems** rendered, and all **10 expanded poems** still showed their old excerpts. The production database itself has not been checked.
  - Scope: **25 poems**, with **1,396 additional verses** if the database matches the live pages: 913 in the 15 new poems and 483 added to the 10 existing poems. Keep the source and attribution notes already in the seed data. No schema changes, unrelated seed entries, or reader changes.

### Expanded poems

| Poem | Live verses | Target verses |
| --- | ---: | ---: |
| واحرّ قلباه | 18 | 38 |
| على قدر أهل العزم | 13 | 46 |
| عمورية | 13 | 71 |
| أراك عصي الدمع | 9 | 54 |
| دع الأيام | 3 | 12 |
| نونية ابن زيدون | 11 | 48 |
| البردة | 9 | 159 |
| سلوا قلبي | 3 | 71 |
| اللغة العربية | 5 | 23 |
| إرادة الحياة | 8 | 53 |

### Before and after the import

- [ ] From a verified production connection, run a read-only preflight for the 25 poem keys and their source and poet references. Check for duplicates, existing records, and changes since PR #25.
- [ ] Review the exact writes, verify a backup and recovery path, and get explicit approval before any production write. Use a scoped input rather than reimporting the two full seed files. Preserve existing verse IDs and references, and stop if the plan would delete a verse or overwrite a later edit.
- [ ] After the approved import, verify all 25 public poem pages and their verse counts. Confirm that نونية القحطاني is discoverable by both its title and opening line in the main library.

This file records the work only. No production changes have been made.
