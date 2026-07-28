import { defineConfig } from 'vitest/config';

/**
 * Standalone config for the API test suite.
 *
 * It deliberately lives in `tests/` (and sets `root` there) so that Vitest does
 * NOT pick up the repository's pre-existing `vitest.workspace.ts`, which wires
 * up a Storybook browser project that requires a `.storybook` config dir.
 */
export default defineConfig({
  root: __dirname,
  test: {
    include: ['**/*.spec.ts'],
    environment: 'node',
    globals: false,
    testTimeout: 60_000,
    hookTimeout: 60_000,
    // The local reference app holds module-level state, so keep files serial
    // to make model ordering assertions deterministic.
    fileParallelism: false,
  },
});
