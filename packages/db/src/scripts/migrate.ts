import { requireDatabaseUrl } from '../client';
import { runMigrations } from '../migrate';
import { loadRootEnv } from './env';

loadRootEnv();
await runMigrations(requireDatabaseUrl());
console.log('Migrations applied.');
