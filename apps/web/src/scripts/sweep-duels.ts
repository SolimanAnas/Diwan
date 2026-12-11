import { existsSync } from 'node:fs';
import { getDb } from '../lib/db';
import { sweepExpiredDuels } from '../lib/duels/service';
import { lapseExpiredVip } from '../lib/frames-server';

const rootEnv = new URL('../../../../.env', import.meta.url);
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const result = await sweepExpiredDuels();
console.info(`Duel sweep complete: ${result.checked} checked, ${result.errors} errors.`);
console.info(`VIP frames taken back: ${await lapseExpiredVip(getDb())}.`);
if (result.errors > 0) process.exit(1);
