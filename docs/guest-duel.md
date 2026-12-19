# Guest duel and saved duel verses

## What signed-out visitors get

- Signed-out visitors play السجال against the bot at `/duels` exactly as a signed-in player starts a bot duel: the same form (النديم, المُساجِل or الجهبذ; last-letter or same-letter; turn time; strikes), the same rules engine, up to thirty turns, and the same score bar, clock and sounds. There is no limit on the number of matches: the result offers **سجال جديد** with the same settings, or a return to the setup form.
- The turn is the signed-in turn panel (`RecitePanel` and `VoiceTurn`): hold the microphone to recite, or type. Guests explicitly opt in before the microphone opens, can withdraw in the duel, and can always type instead. Consent stays in memory for the current match. Offline dictation stays on the device; browser dictation can use the browser’s speech service. With Diwan’s speech provider configured, only an explicitly submitted audio clip is forwarded for transcription; the route checks the current consent affirmation before reading the upload. Diwan does not save or publish guest clips; the notice makes no claim about the provider’s retention.
- Typed and dictated verses are checked against the whole library (`/api/duels/guest/verse`), and the bot answers from the whole verified library at the chosen level (`/api/duels/guest/bot`), using the same `pickLibraryVerse` as signed-in duels. The match itself runs in the browser and nothing about it is stored.
- Each of those calls is limited per visitor (a keyed hash of the address, in the `rate_limits` table): library checks 40 a minute and 600 a day, bot answers 30 a minute and 500 a day, transcriptions 6 a minute and 60 a day. Where the platform gives no trusted address (local development, CI) nothing is limited.
- What still needs an account: XP, rating, seasons and ranked play, duels with friends, the duel list and public recaps.
- Verified public Library verses in the guest duel and signed-in review and turn history have a small heart. **محفوظاتي → أبيات السجال** brings them together. Saving and removing do not call a server action or the account-sync API. Unverified text, player identifiers and recordings are not saved. The list persists in this browser across sign-in; it does not sync to other devices. Existing Library favorites still work as before.

## Checks

- Desktop and phone Playwright coverage: start without sign-in from the bot duel form, type a library verse, get a sourced reply from the library, favorite it, finish the match, start another match at once, reopen saved verses and remove the verse. Only the guest verse and bot endpoints are called.
- Integration coverage (`guest-library.integration.test.ts`): the bot answers at the required letter without repeats, a typed library verse is identified and an original one is not, request bodies are validated, and the per-visitor limits apply only where the address is trusted.
