import { createPlaywrightConfig } from '@nagiyu/playwright-config';

export default createPlaywrightConfig({
  testDir: './tests/integration',
  webServerTimeout: 3 * 60 * 1000,
});
