/** The archive's internal import title is not a bibliographic citation. */
export function publicSourceTitle(title: string): string {
  return /scrapp?er[\s_-]*2/iu.test(title) ? 'الأرشيف الكامل' : title;
}
