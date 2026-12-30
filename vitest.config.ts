import { defineConfig } from 'vitest/config';

// Some tests play whole days, and the machines of GitHub need about three times as long for that.
export default defineConfig({
  test: { include: ['src/**/*.test.ts', 'tools/**/*.test.ts'], testTimeout: 20_000 },
});
