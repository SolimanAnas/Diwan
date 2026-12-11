import { expect, test } from '@playwright/test';
import { expectNoHorizontalOverflow, signInWithProfile, uniqueEmail } from './helpers';

function handleFor(prefix: string) {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}

test('a poll is published to the majlis and voted on once', async ({ browser }, testInfo) => {
  const opts = testInfo.project.use;
  const authorContext = await browser.newContext(opts);
  const readerContext = await browser.newContext(opts);
  const author = await authorContext.newPage();
  const reader = await readerContext.newPage();

  try {
    await signInWithProfile(author, uniqueEmail('poll-author'), handleFor('pa'), 'صاحب الاستطلاع');
    await author.goto('/compose');
    await author.getByRole('link', { name: 'استطلاع', exact: true }).click();
    await expect(author).toHaveURL(/\/compose\/poll$/u);
    await author.getByLabel('السؤال').fill('ما أفخر بيت قالته العرب؟');
    await author.getByLabel('الخيار 1').fill('قفا نبك من ذكرى حبيب ومنزل');
    await author.getByLabel('الخيار 2').fill('على قدر أهل العزم تأتي العزائم');
    await author.getByRole('button', { name: 'أضف خيارًا' }).click();
    await author.getByLabel('الخيار 3').fill('إذا الشعب يومًا أراد الحياة');
    await author.getByRole('button', { name: 'انشر الاستطلاع' }).click();
    await author.waitForURL(/\/posts\//u);
    const postUrl = author.url();
    // The author sees the result from the start (no votes yet).
    await expect(author.getByTestId('poll').getByRole('listitem')).toHaveCount(3);
    await expect(author.getByTestId('poll-footer')).toContainText('٠ صوتًا');

    // A reader sees the options but no counts, votes once, and then sees the result.
    await signInWithProfile(reader, uniqueEmail('poll-reader'), handleFor('pr'), 'قارئ مصوّت');
    await reader.goto(postUrl);
    const poll = reader.getByTestId('poll');
    await expect(poll.getByTestId('poll-footer')).toContainText('صوّت لترى النتيجة');
    await expect(poll).not.toContainText('٪');
    await expectNoHorizontalOverflow(reader);
    await poll.getByRole('button', { name: /على قدر أهل العزم/u }).click();
    await expect(poll.getByTestId('poll-footer')).toContainText('١ صوتًا');
    await expect(poll).toContainText('١٠٠٪');
    await expect(poll.getByRole('button')).toHaveCount(0);
    await reader.screenshot({
      path:
        'C:/Users/Solim/AppData/Local/Temp/claude/s/890928856865/scratchpad/poll-' +
        testInfo.project.name +
        '.png',
    });

    // The vote is kept, and shows in the feed too.
    await reader.reload();
    await expect(reader.getByTestId('poll').getByTestId('poll-footer')).toContainText('١ صوتًا');
    await author.reload();
    await expect(author.getByTestId('poll')).toContainText('١٠٠٪');
  } finally {
    await authorContext.close();
    await readerContext.close();
  }
});
