/*
 * Cache tags of the two small things library pages take from the database; see
 * published-library.ts. Expiring one makes the next visit read it again.
 */

/** Which poems were withdrawn. */
export const WITHDRAWN_TAG = 'library-withdrawn';

/** What readers shared, saved and recorded, per poem. */
export const ACTIVITY_TAG = 'library-activity';
