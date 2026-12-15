/** The latest of these events determines whether a public correction is shown. */
export const ATTRIBUTION_EVENTS = {
  correct: 'post.attribution_correction',
  withdraw: 'post.attribution_correction_withdrawn',
} as const;
