// Copies the brand icons and favicon from the web app, so both editions use one set.
import { cpSync, mkdirSync } from 'node:fs';
const from = new URL('../../web/public/brand/', import.meta.url);
const to = new URL('../public/brand/', import.meta.url);
mkdirSync(to, { recursive: true });
cpSync(from, to, { recursive: true });
cpSync(
  new URL('../../web/public/favicon.ico', import.meta.url),
  new URL('../public/favicon.ico', import.meta.url),
);
