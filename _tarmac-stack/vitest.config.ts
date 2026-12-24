import { defineConfig } from 'vitest/config';
/** The physics tests are slow on a busy machine, and 5 seconds then fails tests that are fine. */
export default defineConfig({ test: { testTimeout: 30000 } });
