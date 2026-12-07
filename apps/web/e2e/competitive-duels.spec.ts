import { expect, test } from '@playwright/test';
import { signInWithProfile, uniqueEmail } from './helpers';

const QIFA = 'قفا نبك من ذكرى حبيب ومنزل *** بسقط اللوى بين الدخول فحومل';

function handleFor(prefix: string) {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}

test('ranked invite duel: progression summary, career profile, leaderboard, and sprite badge', async ({
  browser,
}) => {
  const hostContext = await browser.newContext();
  const guestContext = await browser.newContext();
  const host = await hostContext.newPage();
  const guest = await guestContext.newPage();
  const hostHandle = handleFor('rh');
  const guestHandle = handleFor('rg');

  try {
    await signInWithProfile(host, uniqueEmail('ranked-host'), hostHandle, 'شاعر مصنف');
    await signInWithProfile(guest, uniqueEmail('ranked-guest'), guestHandle, 'خصم مصنف');

    await host.goto('/duels');
    const queueCard = host.getByTestId('ranked-queue-card');
    await expect(queueCard).toBeVisible();

    // RankBadge renders a single sprite slice from /brand/rank-badges.png (not the full sheet).
    const sprite = queueCard.locator('[data-rank-tier]').first();
    await expect(sprite).toBeVisible();
    const styles = await sprite.evaluate((el) => {
      const computed = window.getComputedStyle(el);
      return {
        backgroundImage: computed.backgroundImage,
        backgroundSize: el.style.backgroundSize,
        backgroundPosition: el.style.backgroundPosition,
      };
    });
    expect(styles.backgroundImage).toContain('/brand/rank-badges.png');
    expect(styles.backgroundSize).toMatch(/^\d+(\.\d+)?% auto$/u);
    expect(styles.backgroundPosition).not.toBe('');
    const spriteRes = await host.request.get('/brand/rank-badges.png');
    expect(spriteRes.status()).toBe(200);

    // Start a ranked friend duel.
    await host.getByRole('tab', { name: 'سجال مخصّص' }).click();
    await host.getByRole('radio', { name: /صديق/u }).check();
    await host.getByRole('radio', { name: /سجال مُصنّف/u }).check();
    await host.getByRole('button', { name: 'ابدأ السجال' }).click();
    await host.waitForURL(/\/duels\/[0-9a-f-]{36}$/u);

    const invite = await host.getByTestId('invite-link').textContent();
    const invitePath = new URL(invite!.trim()).pathname;

    await guest.goto(invitePath);
    await guest.getByRole('button', { name: 'انضم وابدأ' }).click();
    await guest.waitForURL(/\/duels\/[0-9a-f-]{36}$/u);

    // Play 1 accepted turn so the ranked duel qualifies for ELO settlement.
    await guest.getByRole('button', { name: 'اكتب البيت بدلًا من التسجيل' }).click();
    await guest.getByLabel('البيت مكتوبًا').fill(QIFA);
    await guest.getByRole('button', { name: 'تحقّق من النص' }).click();
    await guest.getByRole('button', { name: 'أرسله إلى خصمك' }).click();
    await expect(host.getByTestId('review-panel')).toBeVisible();
    await host.getByRole('button', { name: 'اقبله' }).click();
    await expect(guest.getByTestId('duel-turn').first()).toContainText('قبله الخصم');

    // Guest forfeits; host wins and both see post-duel progression summary.
    await guest.getByRole('button', { name: 'انسحب من السجال' }).click();
    await guest.getByRole('button', { name: 'نعم، انسحب' }).click();
    await expect(guest.getByTestId('duel-result')).toHaveText('خسرت');
    await expect(guest.getByTestId('duel-progression')).toBeVisible();
    await expect(host.getByTestId('duel-result')).toHaveText('فزت');
    await expect(host.getByTestId('duel-progression')).toBeVisible();

    // Career profile (/u/[handle]?tab=duels) shows stats and unlocked achievement.
    await host.goto(`/u/${hostHandle}?tab=duels`);
    await expect(host.getByText('أول انتصار')).toBeVisible();
    await expect(host.getByText(/أعلى تصنيف:/u)).toBeVisible();

    // Leaderboard (/duels/leaderboard) lists the ranked winner in both scopes.
    await host.goto('/duels/leaderboard');
    await expect(host.getByRole('heading', { name: 'لوحة المتصدرين', level: 1 })).toBeVisible();
    await expect(host.locator(`a[href="/u/${hostHandle}?tab=duels"]`)).toBeVisible();
    await host.getByRole('link', { name: 'التصنيف العام' }).click();
    await expect(host).toHaveURL(/\/duels\/leaderboard\?scope=alltime/u);
    await expect(host.locator(`a[href="/u/${hostHandle}?tab=duels"]`)).toBeVisible();
  } finally {
    await hostContext.close();
    await guestContext.close();
  }
});

test('ranked matchmaking queue: join, reconnect on reload, cancel, and match two players', async ({
  browser,
}) => {
  const ctxA = await browser.newContext();
  const ctxB = await browser.newContext();
  const pageA = await ctxA.newPage();
  const pageB = await ctxB.newPage();

  try {
    await signInWithProfile(pageA, uniqueEmail('queue-a'), handleFor('qa'), 'متساجل أ');
    await signInWithProfile(pageB, uniqueEmail('queue-b'), handleFor('qb'), 'متساجل ب');

    // Player A joins queue, reloads page to verify reconnect recovery, then cancels.
    await pageA.goto('/duels');
    await pageA.getByRole('button', { name: 'ابحث عن خصم مُصنّف' }).click();
    await expect(pageA.getByText(/جارٍ البحث عن خصم/u)).toBeVisible();

    await pageA.reload();
    await expect(pageA.getByText(/جارٍ البحث عن خصم/u)).toBeVisible();

    await pageA.getByRole('button', { name: 'إلغاء البحث' }).click();
    await expect(pageA.getByRole('button', { name: 'ابحث عن خصم مُصنّف' })).toBeVisible();

    // Both players join the queue and get matched into the same active ranked duel.
    await pageA.getByRole('button', { name: 'ابحث عن خصم مُصنّف' }).click();
    await expect(pageA.getByText(/جارٍ البحث عن خصم/u)).toBeVisible();

    await pageB.goto('/duels');
    await pageB.getByRole('button', { name: 'ابحث عن خصم مُصنّف' }).click();

    await Promise.all([
      pageA.waitForURL(/\/duels\/[0-9a-f-]{36}$/u, { timeout: 15_000 }),
      pageB.waitForURL(/\/duels\/[0-9a-f-]{36}$/u, { timeout: 15_000 }),
    ]);
    expect(pageA.url()).toBe(pageB.url());
  } finally {
    await ctxA.close();
    await ctxB.close();
  }
});
