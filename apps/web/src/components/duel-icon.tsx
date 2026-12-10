import Image from 'next/image';

/** The duel sprite sheet's cut-outs (transparent webp in /brand/duel), with their pixel sizes. */
export const DUEL_ICONS = {
  friend: { src: '/brand/duel/friend.webp', width: 442, height: 411 },
  'friend-invite': { src: '/brand/duel/friend-invite.webp', width: 385, height: 369 },
  'bot-opponent': { src: '/brand/duel/bot-opponent.webp', width: 428, height: 426 },
  jahbadh: { src: '/brand/duel/jahbadh.webp', width: 640, height: 632 },
  'ai-opponent': { src: '/brand/duel/ai-opponent.webp', width: 361, height: 361 },
  'friendly-duel': { src: '/brand/duel/friendly-duel.webp', width: 426, height: 409 },
  'ranked-duel': { src: '/brand/duel/ranked-duel.webp', width: 425, height: 441 },
  'rating-elo': { src: '/brand/duel/rating-elo.webp', width: 350, height: 365 },
  xp: { src: '/brand/duel/xp.webp', width: 367, height: 356 },
  'last-letter': { src: '/brand/duel/last-letter.webp', width: 409, height: 401 },
  'last-letter-key': { src: '/brand/duel/last-letter-key.webp', width: 287, height: 287 },
  'same-letter': { src: '/brand/duel/same-letter.webp', width: 425, height: 424 },
  'letter-coin': { src: '/brand/duel/letter-coin.webp', width: 323, height: 324 },
} as const;

export type DuelIconName = keyof typeof DUEL_ICONS;

/** One decorative duel icon; the label beside it carries the meaning. */
export function DuelIcon({
  name,
  className = 'size-14',
}: {
  name: DuelIconName;
  className?: string;
}) {
  const icon = DUEL_ICONS[name];
  return (
    <Image
      src={icon.src}
      alt=""
      width={icon.width}
      height={icon.height}
      sizes="112px"
      className={`${className} shrink-0 object-contain drop-shadow-[0_3px_4px_rgb(0_0_0/0.18)]`}
    />
  );
}
