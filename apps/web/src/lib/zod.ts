import { z } from 'zod';

// For rules shared with the browser. Zod tries `new Function` once to see if it may compile its
// checks; the content policy refuses that, which would log a violation on every visit.
if (typeof window !== 'undefined') z.config({ jitless: true });

export { z };
