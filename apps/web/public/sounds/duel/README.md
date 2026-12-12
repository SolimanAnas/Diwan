# Duel audio (السجال)

Drop real recordings here and list them in `manifest.json`; no code changes are needed.
Unrecorded foley cues use filtered noise (never a tone). A missing spoken countdown warning is silent; the existing ticks remain.

**Hard rule:** no instruments, melodic chimes, pitched synth tones or arcade buzzers. Every cue is
dry literary/tactile foley, apart from the two spoken cues below.

## Manifest

```json
{ "files": { "turnReady": ["opus", "mp3"], "win": ["opus", "mp3"] } }
```

Each key lists the extensions that exist, tried in order (`opus` first, `mp3` as the fallback).
Only listed files are requested, so absent clips never cause 404s.

## Files

| File (`<key>.opus` / `<key>.mp3`) | Foley                                   | Duration |
| --------------------------------- | --------------------------------------- | -------- |
| `matchStart`                      | spoken «عَلَىٰ بَرَكَةِ اللَّهِ نَبْدَأُ السِّجَالَ»      | ~3.3 s   |
| `turnReady`                       | wooden pen / inkwell-lid tap            | ~100 ms  |
| `micStop`                         | soft quill stroke finishing on paper    | ~140 ms  |
| `verseVerified`                   | wax seal press / double wood tap        | ~240 ms  |
| `versePending`                    | gentle parchment slide / page rustle    | ~220 ms  |
| `opponentVerse`                   | single page turn                        | ~180 ms  |
| `mistake`                         | dull, dry wooden thud                   | ~200 ms  |
| `countdownWarning`                | spoken «الْوَقْتُ يُدَاهِمُكَ»                   | ~2.5 s   |
| `countdownTick`                   | hourglass sand grain / soft dry tick    | ~75 ms   |
| `timeExpired`                     | clasp snap / hollow wood knock          | ~240 ms  |
| `win`                             | wax seal stamp + brief warm brass clink | ~650 ms  |
| `lose`                            | soft heavy leather-book close           | ~480 ms  |

## Recorded announcements

The two clips are owner-supplied recordings for the web/PWA duel. The warning is attempted
once per reciting turn for the local player when strictly under ten seconds remain.
Both announcements honor sound mute and skip playback if the microphone is opening or recording.
Starting a recording cuts off any current announcement so the player does not lose seconds
waiting for it. Timer haptics still work. No changes to match rules, timer lengths, or recorded turns.

## Encoding

- Mono, 44.1 kHz source, trimmed tight (no leading silence: it delays the haptic/sound pairing).
- Opus: `ffmpeg -i in.wav -ac 1 -c:a libopus -b:a 24k -application audio out.opus`
- MP3: `ffmpeg -i in.wav -ac 1 -c:a libmp3lame -b:a 48k out.mp3`
- Normalise peaks to about -6 dBFS; the app applies a 0.65 master gain.
- Keep the whole pack under **150 KB**.
