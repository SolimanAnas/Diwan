# Guest duel and saved duel verses

## What shipped

- Signed-out visitors can choose **جرّب سجالًا واحدًا** at `/duels`. The full typed match uses the same rules engine, last-letter play, three strikes and up to twelve turns. It earns no account XP or rating and uses no microphone or multiplayer request.
- Once the match finishes, that browser offers free signed-in play instead of a second trial. This is a soft, device-local marker, not an account entitlement or a payment gate. Closing or reloading an unfinished match restarts it. If browser storage is blocked, the practice can still be played.
- Verified public Library verses in the guest duel and signed-in review and turn history have a small heart. **محفوظاتي → أبيات السجال** brings them together. Saving and removing do not call a server action or the account-sync API. Unverified text, player identifiers and recordings are not saved. The list persists in this browser across sign-in; it does not sync to other devices. Existing Library favorites still work as before.
- The practice bot uses 188 verses drawn from the repository's verified, public-domain editorial seed corpus. The row shape is poem slug, title, poet, both hemistichs and rhyme letter. The demo does not claim that its small excerpt covers the full Library.

## Checks

- Desktop and phone Playwright coverage: start without sign-in, preview and confirm the opening verse, get a sourced reply, favorite it, finish the match, reopen saved verses, remove it, and verify the completed trial stays completed on reload.
- Unit coverage: use the shared rules engine to confirm the opening and complete the bot's reply; leave unmatched input unsourced.
