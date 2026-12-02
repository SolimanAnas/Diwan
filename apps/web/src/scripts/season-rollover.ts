import { existsSync } from 'node:fs';
import { getDb } from '../lib/db';
import { rolloverSeason } from '../lib/duels/settlement';

const rootEnv = new URL('../../../../.env', import.meta.url);
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const result = await rolloverSeason(getDb());
console.info(
  `Season rollover complete: ended=${result.endedSeasonSlug ?? 'none'}, started=${result.newSeasonSlug}, carriedPlayers=${result.carriedPlayers}`,
);
