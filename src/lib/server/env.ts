import { config } from 'dotenv';
import { applyEnvAliases } from './env-aliases';

// Earlier files take precedence, and variables already set in the host environment are never overridden.
config({ path: ['.env.local', '.env'], quiet: true });
applyEnvAliases();
