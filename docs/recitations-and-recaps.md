# Recitations, voice replies and duel recaps

Milestone 5: voice in the مجلس, and sharing duels publicly. This builds on
the recording pipeline, consent and storage in `docs/voice-and-duels.md`.

## What people can do

- **Publish a recitation (إلقاء).** In the composer (`/compose`, or
  `/compose?recite=1` to open the recorder at once), write a verse or your
  own poem as usual, then «أضف إلقاءك بصوتك»: record up to 60 seconds,
  listen back, re-record, and attach. The post is published as a recitation
  with the recording.
- **Reply by voice.** The reply form on every post has the same recorder: a
  voice reply is a recited verse or poem, with its text.
- **Hear recitations** on posts, in threads, and in the profile tab
  «إلقاءات». Own poetry that was recited also appears under «من نظمه».
- **Share a finished duel** as a public recap page (`/duels/<id>/recap`), with
  or without your recordings, and list it on your profile («سجالات»).
- **Control it all:** delete a post (its recording goes with it), make every
  published recording private at once (Settings → الصوت), or delete all
  recordings.

## Attribution: the text decides, never the audio

- A recitation is a verse post (or an own-poetry post) **plus** a recording.
  Its label is decided on the server from the **written text**, by the same
  matcher and rules as any verse post:
  - a verified library verse becomes «النص موثّق»;
  - a confirmed close match becomes «مرجّح»;
  - anything else is «غير موثّق», with the poet the author names;
  - own poetry is «نص أصلي». A known verse cannot be posted as one's own,
    recited or not.
- A recitation's label never claims the recording was verified: it reads
  «النص موثّق» (not «موثّق»), and the player says «بصوت <name>».
- Speech recognition only offers text. With a real provider, a transcript
  fills the empty verse fields for the author to check. With the mock nothing
  is heard, and the author types the text.
- The text carries the attribution and is what moderators read. That is why
  a voice reply is always a recited text: spoken commentary without text is
  not offered.

## Who can hear a published recording

One rule, `mayListen` in `apps/web/src/lib/audio-access.ts`, decides every
playback (`/api/audio/:id`). It is checked on every request, and responses
are never cached:

| Recording                                 | Who can hear it                                                                                                                                                                                                                                       |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Any                                       | Its owner, always.                                                                                                                                                                                                                                    |
| On a post or reply                        | Anyone who can see the post (signed in or not), **while the author allows public sharing**. Not if the post is deleted, hidden or removed by moderation, or if author and listener have blocked each other. Moderators can hear it to review reports. |
| In a duel                                 | The duel's players.                                                                                                                                                                                                                                   |
| In a public recap                         | Anyone, **if that player chose to include their recordings and still allows public sharing**.                                                                                                                                                         |
| Uploaded but not (yet) attached to a post | Its owner only. It is deleted after 24 hours if never published.                                                                                                                                                                                      |

Everything else is a plain 404, so private recordings are not revealed.

## Consent

Publishing voice needs two consents, given together in the composer
(«أوافق، لنسجّل»):

1. **`audio_recording`**: record and process the voice. The terms version
   (`AUDIO_TERMS_VERSION`, now `2026-12-2`) changed for this milestone,
   because the terms now cover post recordings. Everyone is asked again
   before their next recording.
2. **`audio_public_sharing`**: others may hear recordings attached to
   published posts, and in recaps where the player includes them
   (`PUBLIC_SHARING_TERMS_VERSION`).

The composer's terms say who hears the recording, how long it is kept
(while the post exists; unpublished uploads for 24 hours), how to make it
private or delete it, whether audio leaves our servers, and that attribution
comes from the text.

**Withdrawing public sharing** (Settings → الصوت → «اجعل تسجيلاتي المنشورة
خاصة») silences every published recording of that person at once:

- the posts keep their text;
- other readers see «جعل صاحب المنشور تسجيلاته خاصة»;
- the author can still play their own recordings, marked «لا يسمعه غيرك».

## Retention

| Recording                   | Kept                                                                                            |
| --------------------------- | ----------------------------------------------------------------------------------------------- |
| Duel turn                   | 30 days (`pnpm audio:purge`), including when shown in a recap.                                  |
| Attached to a post or reply | As long as the post exists. Deleting the post deletes the file; «احذف تسجيلاتي» deletes it too. |
| Uploaded, never published   | 24 hours, then purged.                                                                          |

## Duel recaps

- A **finished** duel's recap is public only while **every human player
  agrees** (`duel_participants.recap_consent_at`). Against the library bot,
  the player alone decides.
- **Either player can withdraw at any time.** The recap becomes private
  again at once (the page answers 404, and it leaves the profile list).
- Before it is public, the players see a **private preview** at the same
  address (never indexed).
- **Recordings are per player and opt-in** (`recap_include_audio`), and need
  public-sharing consent. Withdrawing public sharing silences them in the
  recap too. Duel recordings still expire after 30 days, so a recap keeps its
  text but loses its audio then.
- **Every verse keeps its duel labels**: how it was identified («موثّق»,
  «النص موثّق», «مرجّح»…), how its text was entered (heard, typed,
  corrected, from the library), and how it was judged (accepted, challenged,
  accepted on time-out, by the bot). A typed or disputed verse never reads
  as verified.
- The page has Open Graph metadata (title like «فاز X على Y», and the score)
  for sharing, and a share button.

## Known limitations

- **Speech recognition is still the mock**, so authors type every text. No
  provider has been evaluated (no credentials or consented recordings yet).
- **No spoken commentary without text** (see _Attribution_).
- **Recordings live on local disk** (development limitation). Durable shared
  storage is required before public launch.
- **Recap audio disappears after 30 days**, with the duel's recordings.
- **Quick-match and spectators are not built.**
- **Recaps have no social preview image**, only title and description.
