import { defineConfig } from 'vitest/config';

/**
 * Firestore rules tests run against the emulator over the client SDK, so they
 * need a node environment and none of the jsdom/react setup the UI suite uses.
 * Start the emulator first: npm run emulator
 */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/rules/**/*.test.ts'],
    testTimeout: 20000,
    hookTimeout: 30000,
    fileParallelism: false,
    restoreMocks: true,
  },
});
