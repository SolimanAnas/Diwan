import { expect, test } from '@playwright/test';
import { expectNoHorizontalOverflow, signInWithProfile, uniqueEmail } from './helpers';

function handleFor(prefix: string) {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}

test('a friend joins through an invite link and shows up for the inviter', async ({
  browser,
}, testInfo) => {
  const opts = testInfo.project.use;
  const inviterContext = await browser.newContext(opts);
  const friendContext = await browser.newContext(opts);
  const inviter = await inviterContext.newPage();
  const friend = await friendContext.newPage();

  try {
    await signInWithProfile(inviter, uniqueEmail('ref-inviter'), handleFor('ri'), 'الداعي');
    await inviter.goto('/invite');
    await expect(inviter.getByRole('heading', { level: 1, name: 'ادعُ أصدقاءك' })).toBeVisible();
    await expect(inviter.getByTestId('referrals-joined')).toHaveText('٠');
    await expect(inviter.getByRole('progressbar', { name: 'أصدقاء احتُسبوا' })).toBeVisible();
    await expectNoHorizontalOverflow(inviter);
    const link = (await inviter.getByTestId('invite-link').textContent())!.trim();
    expect(link).toMatch(/\/r\/[\w-]{6,16}$/u);

    // The friend follows the link (the code waits in a cookie), then makes a profile.
    await friend.goto(new URL(link).pathname);
    await expect(friend).toHaveURL(/\/$/u);
    await signInWithProfile(friend, uniqueEmail('ref-friend'), handleFor('rf'), 'الصديق');

    await inviter.reload();
    await expect(inviter.getByTestId('referrals-joined')).toHaveText('١');
    // Not counted until the friend has been here a day and has read or posted.
    await expect(inviter.getByTestId('referrals-counted')).toHaveText('٠');
  } finally {
    await inviterContext.close();
    await friendContext.close();
  }
});
