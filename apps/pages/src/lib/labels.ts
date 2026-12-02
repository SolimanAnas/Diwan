/** Arabic labels for trust and rights states. One vocabulary across the product. */

export const ATTRIBUTION_LABELS = {
  established: 'ثابت النسبة',
  attributed: 'منسوب',
  disputed: 'مختلف في نسبته',
  unknown: 'مجهول القائل',
} as const;

export const VERIFICATION_LABELS = {
  verified: 'موثّق',
  unreviewed: 'لم يُراجَع بعد',
  needs_correction: 'بحاجة إلى تصحيح',
  rejected: 'مرفوض',
} as const;

export const RIGHTS_LABELS = {
  public_domain: 'ملك عام',
  licensed: 'مرخّص',
  user_original: 'نص أصلي لصاحبه',
  unknown: 'غير معروفة',
  takedown: 'محجوب',
} as const;

export const TEXT_ORIGIN_LABELS = {
  editorial_transcription: 'نسخه محرّرونا وقابلوه على المرجع',
  source_transcription: 'منقول من المرجع',
} as const;

/** Labels on posts and recognised verses (feed, duels). */
export const POST_ATTRIBUTION_LABELS = {
  verified: 'موثّق',
  likely: 'مرجّح',
  unverified: 'غير موثّق',
  original: 'نص أصلي',
} as const;
