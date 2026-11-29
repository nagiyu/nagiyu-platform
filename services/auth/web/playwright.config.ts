import { config } from 'dotenv';
import { resolve } from 'path';
import { createPlaywrightConfig } from '@nagiyu/playwright-config';

// テスト環境用の .env.test を読み込む
config({ path: resolve(__dirname, '.env.test') });

export default createPlaywrightConfig({
  webServerUrl: 'http://localhost:3000/api/health',
});
