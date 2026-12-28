import { defineConfig } from '@playwright/test';

// Logic tests for the reminder rules (spec 12). They run in Node, no browser: `npm test`.
export default defineConfig({
  testDir: './tests',
  reporter: 'list',
});
