/** How long a suspension can last, in days. A moderator picks one; none is open-ended. */
export const SUSPENSION_DAYS = [1, 3, 7, 30] as const;
export type SuspensionDays = (typeof SUSPENSION_DAYS)[number];

export const SUSPENSION_LABELS: Record<SuspensionDays, string> = {
  1: 'يوم',
  3: '٣ أيام',
  7: 'أسبوع',
  30: 'شهر',
};

/** The sentence a reader sees when they try to publish while suspended. */
export function suspendedMessage(until: Date): string {
  const date = new Intl.DateTimeFormat('ar', { dateStyle: 'long' }).format(until);
  return `نشرك موقوف مؤقتًا حتى ${date}. تستطيع القراءة والتفاعل كالمعتاد.`;
}
