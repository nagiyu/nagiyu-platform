// 道具の範囲の外の依存 (typescript-eslint など) を足さず、eslint 組み込みの規則だけで JS/MJS を検査する
export default [
  {
    files: ['**/*.{js,mjs}'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'module' },
    rules: { 'no-unused-vars': 'error', eqeqeq: 'error' },
  },
  { ignores: ['node_modules/**', 'coverage/**', 'jest.config.js'] },
];
