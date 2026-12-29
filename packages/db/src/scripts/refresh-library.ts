/**
 * Published pages keep a copy of the library for up to a day. After changing it, ask the site to
 * read it again. A failure never undoes the import: the pages catch up by themselves.
 */
export async function refreshPublishedLibrary(env: NodeJS.ProcessEnv = process.env): Promise<void> {
  const later =
    'The site shows this within a day, or at once from /moderation («حدّث المكتبة الآن»).';
  const { LIBRARY_REFRESH_URL: url, CRON_SECRET: secret } = env;
  if (!url || !secret) {
    console.log(`${later} Set LIBRARY_REFRESH_URL and CRON_SECRET to refresh it automatically.`);
    return;
  }
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { authorization: `Bearer ${secret}` },
      // A redirect would drop the POST or hand the secret to another address.
      redirect: 'error',
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    console.log('Published pages refreshed.');
  } catch (error) {
    console.warn(`Could not refresh the published pages (${String(error)}). ${later}`);
  }
}
