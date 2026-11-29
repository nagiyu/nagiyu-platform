import { defineConfig, globalIgnores } from 'eslint/config';
import base from '@nagiyu/eslint-config/base';
import next from '@nagiyu/eslint-config-next';
import noRestrictedMui from '../../libs/ui/eslint.config.no-restricted-mui.mjs';

export default defineConfig([
  ...base,
  ...next,
  noRestrictedMui,
  // next-pwa が生成するファイルは lint 対象外
  globalIgnores(['public/sw.js', 'public/workbox-*.js']),
]);
