# Offline archive: physical-device test checklist

Applies to the live web app (`apps/web`) once deployed. Automated tests cover desktop Chromium and
Pixel 7 emulation only; **iOS Safari and real Android Chrome have not been tested by automation.**
Record the device, OS and browser version with every result.

## Automated worker checks (web and GitHub Pages)

Both editions now build from the same [archive worker](../packages/archive-client/assets/diwan-sqlite-worker.js).
GitHub Pages keeps its full poet list; the web reader still requests one page at a time.

CI runs the same offline lifecycle scenarios at the root path and under `/Diwan`: reopen the
installed archive with the network off, reject a bad checksum or incompatible archive without
replacing the old copy, resume a short download with HTTP Range after a reload, and reopen and
remove the new archive without clearing unrelated local storage. The tests use real browser
workers, OPFS and gzip, with mock SQLite responses, two tiny synthetic releases and a test-only
cached shell. They do not test the deployed service workers, actual SQLite exports, or full-size
downloads on real phones. The physical-device checklist below still applies.

Run just this suite without PostgreSQL, the app server, or the live archive host:

```sh
pnpm --filter web exec playwright install chromium
pnpm --filter web exec playwright test --config=playwright.archive.config.ts --workers=1
```

## Reported checks

- **2026-12-12, Android Chromium:** The maintainer reported that the offline archive check worked. Device/browser versions and per-step A–F results were not recorded with that report.
- **iPhone Safari:** The physical-device pass is still pending. Include offline restart, an interrupted update, and low-storage behavior.

## Before you start

- Deployed origin: `https://diwanlibrary.com` (`www.` and the old `diwan-amber.vercel.app` redirect to it;
  the R2 CORS list allows the bare and `www.` domains, the old vercel.app origins, github.io and localhost).
- A **Wi-Fi** connection with at least **1.5 GB free** on the phone (207 MB download, about 613 MB installed,
  and room to update).
- Use a normal (non-private) tab. Private mode is expected to report "unsupported".
- Android: Chrome ≥ 109. iOS: Safari ≥ 16.4 (iOS 17 or later recommended).
- Optional, Android only, to watch the console: Chrome on the desktop → `chrome://inspect` → the phone.

## A. Download (both platforms)

| #   | Step                                                                              | Expected                                                                                                    | Result |
| --- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------ |
| A1  | Open **Library**, expand «المكتبة الكاملة دون اتصال», tap «تحميل المكتبة الكاملة» | A confirmation shows **207 MB** download / **613 MB** installed and recommends Wi-Fi. Nothing downloads yet |        |
| A2  | (iOS only) read the confirmation                                                  | An extra note about Safari clearing site data and adding Diwan to the Home Screen                           |        |
| A3  | Tap «ابدأ التحميل»                                                                | Progress bar with MB and %, phases: download → SHA-256 check → unpack → activate                            |        |
| A4  | Wait for completion                                                               | «مُثبّتة على هذا الجهاز: ١٬٠٤١٬٣٦٥ بيت · ٨٤٬٢٤٤ قصيدة · ٥١٨ شاعر»                                             |        |
| A5  | Watch the page while it runs                                                      | No crash, no blank page, no out-of-memory reload; the phone does not get unusably hot                       |        |

## B. Interruptions

| #   | Step                                                                                    | Expected                                                                           | Result |
| --- | --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ------ |
| B1  | Start a fresh download (Settings → Library, or remove first). At ~30%, tap «إيقاف مؤقت» | Download stops; message is not alarming                                            |        |
| B2  | Tap «تحميل المكتبة الكاملة» → «ابدأ التحميل» again                                      | It **resumes** (progress starts near 30%, not 0%)                                  |        |
| B3  | Start again; at ~30% turn on **airplane mode** for 20 s, then off                       | Error or stall is reported; retrying resumes, not restarts                         |        |
| B4  | Start again; at ~30% **switch to another app for 1 minute**, return                     | Either continues or can be resumed from the same point                             |        |
| B5  | Start again; at ~30% **close the tab / swipe the browser away**, reopen the site        | Previous library still works; the download can be resumed                          |        |
| B6  | During the «فك الضغط» (unpack) phase, force-close the browser                           | On reopen the app is not broken: curated library works, and you can download again |        |

## C. Using the archive

| #   | Step                                                               | Expected                                                                                     | Result |
| --- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- | ------ |
| C1  | Library → search «الصبر»                                           | About 2,769 results, labelled as from the local archive; seal only on verified verses        |        |
| C2  | Open **تصفية**: poet (≈518 names), era, meter, rhyme, start letter | All lists are filled from the archive; applying one filters results; chips show names        |        |
| C3  | Clear search → browse index                                        | All poets grouped by era; sort by era/name/fame; meters/rhymes/start letters                 |        |
| C4  | Open a poet with many poems («ابن الرومي»)                         | Page appears within a few seconds; «عرض المزيد» loads the next 50                            |        |
| C5  | Open an archive-only poem                                          | Reads cleanly (no warning banner); copy and share work; a one-line source note at the bottom |        |
| C6  | Open a **curated** result (verified seal)                          | Opens the normal curated poem page with favourites, share, report                            |        |
| C7  | Rotate the phone; use the largest text size                        | No horizontal scrolling, nothing clipped                                                     |        |

## D. Offline

| #   | Step                                                                                | Expected                                                       | Result |
| --- | ----------------------------------------------------------------------------------- | -------------------------------------------------------------- | ------ |
| D1  | With the archive installed, load Library once online, then enable **airplane mode** | —                                                              |        |
| D2  | Open `/library?q=الصبر` (type it in the address bar or use a bookmark)              | The offline reader shows «أنت دون اتصال…» and the same results |        |
| D3  | Tap a result                                                                        | The poem opens offline                                         |        |
| D4  | Fully close the browser, reopen it **while still offline**, open the site           | Offline reader still works (archive survived the restart)      |        |
| D5  | Remove the archive (below), stay offline, open the site                             | The ordinary «لا اتصال بالإنترنت» page                         |        |

## E. Storage loss and removal

| #   | Step                                                                                           | Expected                                                                                                  | Result |
| --- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------ |
| E1  | Settings → Library → «حذف الأرشيف المحلي»                                                      | Archive removed; library falls back to curated; usage drops (Android: Settings → Apps → Chrome → Storage) |        |
| E2  | Reinstall, then clear **site data** for the site from the browser's own settings               | Next visit: no crash; library shows curated results; the download panel offers to download again          |        |
| E3  | **iOS only:** install the archive, then leave the site unused (no Home Screen app) for 7+ days | Safari may delete it. Expected result is the same as E2, not an error page                                |        |
| E4  | **iOS only:** add Diwan to the Home Screen first, then install the archive from that app       | Archive persists across restarts of the Home Screen app                                                   |        |

## F. Updates

Needs a newer archive version published to R2 (a new file name; see
`docs/sqlite-pwa-audit-and-handoff.md`). Then:

| #   | Step                                                         | Expected                                                         | Result |
| --- | ------------------------------------------------------------ | ---------------------------------------------------------------- | ------ |
| F1  | «التحقق من التحديثات»                                        | Shows the new version and size                                   |        |
| F2  | Start «تحديث الآن», interrupt it (airplane mode / close tab) | The **old** archive still works; update can be resumed           |        |
| F3  | Finish the update                                            | New counts/version; old data is gone (storage back to ~one copy) |        |

## What to report

For any failure: device model, OS version, browser version, the step number, whether the page was in the
foreground, free storage, a screenshot, and (Android) the console output from `chrome://inspect`.

## Low-storage recovery

If storage runs out during an archive download or update, the web and static workers now return an Arabic message telling the reader to free space and try again. Recognized browser quota and SQLite disk-full errors are covered by automated worker tests. Checksum and network errors remain separate. The change does not alter the download, resume, or activation paths. A physical iPhone low-storage test is still pending.
