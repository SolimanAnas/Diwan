/**
 * Validation limits shared by the database constraints and the application.
 * Dependency-free so client code can import it without pulling in the ORM.
 */

/** Handles: lowercase Latin letters, digits and underscore (URL-safe, not spoofable). */
export const HANDLE_PATTERN = '^[a-z0-9_]{3,20}$';
export const DISPLAY_NAME_MAX = 50;
export const BIO_MAX = 280;
export const POST_BODY_MAX = 4000;
