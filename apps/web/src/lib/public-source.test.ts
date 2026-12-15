import { describe, expect, it } from 'vitest';
import { publicSourceTitle } from './public-source';

describe('public source titles', () => {
  it('replaces the internal archive title even for existing imports', () => {
    expect(publicSourceTitle('أرشيف الشعر العربي الكلاسيكي (scrapper_2)')).toBe('الأرشيف الكامل');
  });

  it('keeps a real bibliographic citation unchanged', () => {
    expect(publicSourceTitle('ديوان جرير، تحقيق نعمان طه')).toBe('ديوان جرير، تحقيق نعمان طه');
  });
});
