import { existsSync } from 'node:fs';
import { sweepExpiredDuels } from '../lib/duels/service';

const rootEnv = new URL('../../../../.env', import.meta.url);
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const result = await sweepExpiredDuels();
console.info(`Duel sweep complete: ${result.checked} checked, ${result.errors} errors.`);
if (result.errors > 0) process.exit(1);
