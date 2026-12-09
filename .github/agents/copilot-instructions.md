# Nagiyu Platform 開発ガイドライン

全機能計画から自動生成されます。最終更新日: 2026-02-27

## 使用中の技術スタック

- **言語**: TypeScript 5.x
- **ランタイム**: Node.js 22+
- **フレームワーク**: VitePress（docs-site）
- **テスト**: Jest（ユニット）
- **CI/CD**: GitHub Actions
- **パッケージ管理**: npm workspaces

## プロジェクト構成

```text
nagiyu-platform/
├── docs/               # ドキュメント
├── docs-site/          # docs/ を公開する VitePress サイト
├── packages/           # @nagiyu/toolchain（道具の版を束ねる）
└── tools/              # アイコンの素材
```

サービスと基盤（nagiyu/nagiyu-shared-infra）は別のリポジトリにある。共通ライブラリ (`@nagiyu/common`・`browser`・`react`・`nextjs`・`aws`・`ui`) も、パッケージごとのリポジトリ (nagiyu/nagiyu-common ほか) にあり、変更と publish もそちらで行う。

## コマンド

```bash
# テスト実行
npm run test --workspace @nagiyu/{package}
npm run test:coverage --workspace @nagiyu/{package}

# Lint / フォーマット
npm run lint --workspace @nagiyu/{package}
npm run format:check --workspace @nagiyu/{package}
npm run format --workspace @nagiyu/{package}

# docs-site のビルド
npm run build --workspace @nagiyu/docs-site
```

## コードスタイル

### TypeScript

- `@nagiyu/tsconfig` を継承すること
- strict mode 必須
- 型定義は `types/` ディレクトリに集約
- クラスプロパティはコンストラクタパラメータで定義しない
- アクセス修飾子（public/private/protected）を必ず明示

### ESLint

- `@nagiyu/eslint-config` を継承すること
- `@typescript-eslint/parameter-properties`: クラスプロパティの明示定義を強制
- `@typescript-eslint/explicit-member-accessibility`: アクセス修飾子を強制

### Prettier

- `semi: true`（セミコロン必須）
- `singleQuote: true`（シングルクォート）
- `printWidth: 100`（1行100文字以内）
- `tabWidth: 2`（インデント2スペース）
- `trailingComma: "es5"`（末尾カンマ）

## 最近の変更

[直近3機能とその追加内容]

<!-- MANUAL ADDITIONS START -->
<!-- MANUAL ADDITIONS END -->
