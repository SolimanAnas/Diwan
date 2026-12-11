import { expect, test } from '@playwright/test';
import { expectNoHorizontalOverflow, signInWithProfile, uniqueEmail } from './helpers';

function handleFor(prefix: string) {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}

test('a reader challenges another: notified, the time limit shown, accepted or declined', async ({
  browser,
}, testInfo) => {
  const opts = testInfo.project.use;
  const hostContext = await browser.newContext(opts);
  const guestContext = await browser.newContext(opts);
  const host = await hostContext.newPage();
  const guest = await guestContext.newPage();
  const guestHandle = handleFor('ig');

  try {
    await signInWithProfile(host, uniqueEmail('inv-host'), handleFor('ih'), 'شاعر متحدٍّ');
    await signInWithProfile(guest, uniqueEmail('inv-guest'), guestHandle, 'شاعر مدعو');

    // From the other poet's profile: «تحدَّ» opens the challenge form with a time limit.
    await host.goto(`/u/${guestHandle}`);
    await host.getByRole('link', { name: 'تحدَّ', exact: true }).click();
    await expect(host.getByRole('heading', { level: 1, name: 'شاعر مدعو' })).toBeVisible();
    await expect(host.getByText('مهلة الردّ على التحدي')).toBeVisible();
    await host.getByText('٦ ساعات', { exact: true }).click();
    await host.getByRole('button', { name: 'أرسل التحدي' }).click();
    await host.waitForURL(/\/duels\/[0-9a-f-]{36}$/u);
    await expect(host.getByTestId('invite-pending')).toContainText('وصله إشعار بتحدّيك');
    const duelUrl = host.url();

    // The poet sees it as a notification, with its deadline.
    await guest.goto('/notifications');
    const list = guest.getByTestId('notifications');
    await expect(list).toContainText('تحداك شاعر متحدٍّ في مساجلة');
    await expect(list).toContainText('تنتهي المهلة');
    await expectNoHorizontalOverflow(guest);
    await list.getByRole('link', { name: /تحداك شاعر متحدٍّ/u }).click();
    await expect(guest).toHaveURL(/\/duels\/join\//u);
    await expect(guest.getByRole('heading', { level: 1 })).toContainText('يتحدّاك في مساجلة');
    await expect(guest.getByTestId('invite-expiry')).toContainText('تنتهي مهلة التحدي');

    // A third reader cannot take it.
    const other = await browser.newContext(opts);
    const third = await other.newPage();
    await signInWithProfile(third, uniqueEmail('inv-third'), handleFor('it'), 'قارئ ثالث');
    await third.goto(guest.url());
    await expect(third.getByText('هذا التحدي موجَّه إلى قارئ آخر.')).toBeVisible();
    await other.close();

    // The challenged poet accepts, and the duel starts for both.
    await guest.getByRole('button', { name: 'انضم وابدأ' }).click();
    await guest.waitForURL(/\/duels\/[0-9a-f-]{36}$/u);
    await host.goto(duelUrl);
    await expect(host.getByTestId('invite-pending')).toHaveCount(0);
  } finally {
    await hostContext.close();
    await guestContext.close();
  }
});
