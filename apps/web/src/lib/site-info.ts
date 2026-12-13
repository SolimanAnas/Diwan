/**
 * Facts the legal and about pages state. Keep them in one place so the pages
 * never disagree with each other.
 */
export const SUPPORT_EMAIL = 'support@diwanlibrary.com';

/** When the privacy policy and terms were last revised (shown on both pages). */
export const LEGAL_UPDATED = '7 ديسمبر 2026';

/** Days a private duel recording is kept before it is deleted (see audio retention). */
export const PRIVATE_AUDIO_RETENTION_DAYS = 30;

/** How long we take to act on an account-deletion request. */
export const DELETION_DAYS = 30;

/** Keep previews and local builds pointing at the public site for search and sharing. */
export const SITE_ORIGIN = 'https://diwanlibrary.com';
export const ANDROID_PACKAGE = 'com.diwanlibrary.twa';
export const GOOGLE_PLAY_URL = `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}`;
export const TESTING_GROUP_URL = 'https://t.me/Diwan_Testing';
