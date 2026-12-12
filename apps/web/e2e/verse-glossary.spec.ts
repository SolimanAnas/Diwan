import { expect, test } from '@playwright/test';

const pilot = '/poems/antara-bin-shaddad-s2-42-113';

test('glosses the two senses of حد in the opening of Amuriyya', async ({ page }) => {
  await page.goto('/poems/abu-tammam-amuriyya#v1');
  const verse = page.locator('#v1');
  await verse
    .getByRole('button', { name: /^معنى / })
    .first()
    .click();
  const note = verse.getByRole('region', { name: 'المعنى في هذا البيت' });
  await expect(note).toContainText('الفصل بين الجدّ واللعب');
  await expect(note.getByRole('link', { name: /أبو تمام/ })).toBeVisible();
});

test('opens the sourced شرح for التنبال in the al-Mutanabbi reader', async ({ page }) => {
  await page.goto('/poems/mutanabbi-la-khayla-indaka#v39');
  const verse = page.locator('#v39');
  await verse
    .getByRole('button', { name: /^معنى / })
    .first()
    .click();
  const note = verse.getByRole('region', { name: 'المعنى في هذا البيت' });
  await expect(note).toContainText('القصير');
  await expect(note.getByRole('link', { name: /المعري/ })).toBeVisible();
});

test('opens a difficult word meaning in context, with its reference', async ({ page }) => {
  await page.goto(pilot);
  const verse = page.locator('#v3');
  const first = verse.getByRole('button', { name: 'معنى يَومَ كَريهَةٍ' });
  const next = verse.getByRole('button', { name: 'معنى الجَحفَلِ' });

  await expect(first).toHaveAttribute('aria-expanded', 'false');
  await first.click();
  await expect(verse.getByRole('region', { name: 'المعنى في هذا البيت' })).toContainText(
    'يوم قتال شديد',
  );
  await expect(first).toHaveAttribute('aria-expanded', 'true');
  await next.focus();
  await page.keyboard.press('Enter');
  await expect(verse.getByRole('region', { name: 'المعنى في هذا البيت' })).toContainText(
    'الجيش الكبير',
  );
  await expect(verse.getByRole('link', { name: 'لسان العرب، مادة جحفل' })).toBeVisible();
  await expect(first).toHaveAttribute('aria-expanded', 'false');
  await page.keyboard.press('Escape');
  await expect(next).toHaveAttribute('aria-expanded', 'false');

  await verse.getByRole('link', { name: /افتح البيت/ }).click();
  await expect(page).toHaveURL(/\/verses\//);
  await page.getByRole('button', { name: 'معنى الجَحفَلِ' }).click();
  await expect(page.getByRole('region', { name: 'المعنى في هذا البيت' })).toContainText(
    'الجيش الكبير',
  );
});

test('unannotated poems keep the plain reading experience', async ({ page }) => {
  await page.goto('/poems/shafii-da-al-ayyam');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: /^معنى / })).toHaveCount(0);
});

test('a multi-word expression opens as one gloss without changing the verse', async ({ page }) => {
  await page.goto('/poems/imru-al-qays-muallaqa');
  const verse = page.locator('#v1');
  const half = verse.locator('.verse-ajuz');
  const original = await half.textContent();
  const phrase = half.getByRole('button');
  await expect(phrase).toHaveCount(1);
  await phrase.click();
  await expect(verse.getByRole('region', { name: 'المعنى في هذا البيت' })).toContainText(
    'طرف الرمل',
  );
  await expect(half).toHaveText(original!);
});

for (const { slug, half, meaning } of [
  { slug: 'zuhayr-muallaqa', half: 'sadr', meaning: 'آثار منزل أم أوفى' },
  { slug: 'labid-muallaqa', half: 'sadr', meaning: 'اندثرت معالم المساكن' },
  { slug: 'antara-muallaqa', half: 'sadr', meaning: 'هل ترك السابقون' },
]) {
  test(`shows a sourced opening-verse meaning in ${slug}`, async ({ page }) => {
    await page.goto(`/poems/${slug}`);
    const firstVerse = page.locator('#v1');
    await firstVerse.locator(`.verse-${half}`).getByRole('button').first().click();
    const gloss = firstVerse.getByRole('region', { name: 'المعنى في هذا البيت' });
    await expect(gloss).toContainText(meaning);
    await expect(gloss.getByRole('link')).toHaveAttribute('href', /^https:\/\/islamport\.com\//);
  });
}

test('opens a phrase meaning on a poem added by the editorial batch', async ({ page }) => {
  await page.goto('/poems/kab-banat-suad');
  const verse = page.locator('#v2');
  const phrase = verse.getByRole('button', { name: /^معنى غَداةَ/ });
  await phrase.click();
  const gloss = verse.getByRole('region', { name: 'المعنى في هذا البيت' });
  await expect(gloss).toContainText('صباح الفراق');
  await expect(gloss.getByRole('link', { name: /شرح المعلّقات/ })).toBeVisible();
});

test('opens a contextual note in the final verse of the Imru’ al-Qays reader', async ({ page }) => {
  await page.goto('/poems/imru-al-qays-muallaqa#v77');
  const verse = page.locator('#v77');
  await verse.getByRole('button', { name: /^معنى / }).click();
  const gloss = verse.getByRole('region', { name: 'المعنى في هذا البيت' });
  await expect(gloss).toContainText('الأوعال');
  await expect(gloss.getByRole('link', { name: /الزوزني/ })).toBeVisible();
});

for (const { slug, last, meaning } of [
  { slug: 'tarafa-muallaqa', last: 120, meaning: 'الوعيد بالشرّ' },
  { slug: 'zuhayr-muallaqa', last: 62, meaning: 'الإكثار من السؤال' },
  { slug: 'antara-muallaqa', last: 75, meaning: 'مسنّ' },
  { slug: 'labid-muallaqa', last: 88, meaning: 'الخصال الدنيئة' },
  { slug: 'nabigha-muallaqa', last: 50, meaning: 'عذر واعتذار' },
  { slug: 'abid-muallaqa', last: 46, meaning: 'صوتًا ضعيفًا' },
  { slug: 'amr-bin-kulthum-muallaqa', last: 103, meaning: 'انقطاع الطفل' },
  { slug: 'harith-muallaqa', last: 82, meaning: 'تُنسب إليه الوقعة' },
  { slug: 'al-asha-muallaqa', last: 66, meaning: 'على الأقدام' },
]) {
  test(`shows a note at the end of ${slug}`, async ({ page }) => {
    await page.goto(`/poems/${slug}#v${last}`);
    const verse = page.locator(`#v${last}`);
    await verse.getByRole('button', { name: /^معنى / }).click();
    await expect(verse.getByRole('region', { name: 'المعنى في هذا البيت' })).toContainText(meaning);
  });
}

for (const { slug, position, meaning } of [
  { slug: 'mutanabbi-wa-harra-qalbah', position: 1, meaning: 'فتور' },
  { slug: 'mutanabbi-ala-qadr', position: 3, meaning: 'الكثيرة العدد' },
  { slug: 'mutanabbi-araqun-ala-araq', position: 1, meaning: 'حرقة وجد' },
]) {
  test(`opens a sourced al-Mutanabbi note in ${slug}`, async ({ page }) => {
    await page.goto(`/poems/${slug}#v${position}`);
    const verse = page.locator(`#v${position}`);
    await verse
      .getByRole('button', { name: /^معنى / })
      .first()
      .click();
    const note = verse.getByRole('region', { name: 'المعنى في هذا البيت' });
    await expect(note).toContainText(meaning);
    await expect(note.getByRole('link', { name: /الواحدي/ })).toBeVisible();
  });
}

test('opens a source-linked meaning in al-Buhturi’s Iwan reader', async ({ page }) => {
  await page.goto('/poems/buhturi-suntu-nafsi#v1');
  const verse = page.locator('#v1');
  await verse.getByRole('button', { name: /^معنى / }).click();
  const note = verse.getByRole('region', { name: 'المعنى في هذا البيت' });
  await expect(note).toContainText('عطاء اللئيم');
  await expect(note.getByRole('link', { name: /لسان العرب/ })).toBeVisible();
});

test('opens al-Khansa’s sourced meaning without changing the verse text', async ({ page }) => {
  await page.goto('/poems/al-khansa-s2-16-26#v1');
  const verse = page.locator('#v1');
  const verseLine = verse.locator('.verse-line');
  const original = await verseLine.textContent();
  await verse.getByRole('button', { name: /^معنى / }).click();
  const note = verse.getByRole('region', { name: 'المعنى في هذا البيت' });
  await expect(note).toContainText('يصيب العين');
  await expect(note.getByRole('link', { name: /إيضاح شواهد الإيضاح/ })).toBeVisible();
  expect(await verseLine.textContent()).toBe(original);
});

test('opens a new note alongside the previously annotated Banat Suad reader', async ({ page }) => {
  await page.goto('/poems/kab-banat-suad#v1');
  const verse = page.locator('#v1');
  await verse.getByRole('button', { name: /^معنى / }).click();
  const note = verse.getByRole('region', { name: 'المعنى في هذا البيت' });
  await expect(note).toContainText('أضناه الهوى');
  await expect(note.getByRole('link', { name: /ابن هشام/ })).toBeVisible();
});

test('opens the sourced contextual meaning at the start of Lamiyyat al-Arab', async ({ page }) => {
  await page.goto('/poems/shanfara-lamiyyat-al-arab#v1');
  const verse = page.locator('#v1');
  await verse.getByRole('button', { name: /^معنى / }).click();
  const note = verse.getByRole('region', { name: 'المعنى في هذا البيت' });
  await expect(note).toContainText('الإبل التي تُركب');
  await expect(note.getByRole('link', { name: /لامية العرب/ })).toBeVisible();
});

test('opens the sourced sense of Ibn al-Farid’s opening word', async ({ page }) => {
  await page.goto('/poems/ibn-al-farid-qalbi-yuhaddithuni#v1');
  const verse = page.locator('#v1');
  await verse.getByRole('button', { name: /^معنى / }).click();
  const note = verse.getByRole('region', { name: 'المعنى في هذا البيت' });
  await expect(note).toContainText('يخبره قلبه');
  await expect(note.getByRole('link', { name: /شرح ديوان ابن الفارض/ })).toBeVisible();
});

test('opens Shawqi’s sourced phrase about honoring a teacher', async ({ page }) => {
  await page.goto('/poems/shawqi-qum-lil-muallim#v1');
  const verse = page.locator('#v1');
  await verse.getByRole('button', { name: /^معنى / }).click();
  const note = verse.getByRole('region', { name: 'المعنى في هذا البيت' });
  await expect(note).toContainText('توقير');
  await expect(note.getByRole('link', { name: /الشوقيات/ })).toBeVisible();
});

test('opens the meaning of Jarir’s opening phrase in the displayed edition', async ({ page }) => {
  await page.goto('/poems/jarir-ban-al-khalit#v1');
  const verse = page.locator('#v1');
  await verse.getByRole('button', { name: /^معنى / }).click();
  const note = verse.getByRole('region', { name: 'المعنى في هذا البيت' });
  await expect(note).toContainText('رحل الرفاق');
  await expect(note.getByRole('link', { name: /جرير/ })).toBeVisible();
});
