// Copies the brand icons from the web app, so both editions use one set.
import { cpSync, mkdirSync } from 'node:fs';
const from = new URL('../../web/public/brand/', import.meta.url);
const to = new URL('../public/brand/', import.meta.url);
mkdirSync(to, { recursive: true });
cpSync(from, to, { recursive: true });
