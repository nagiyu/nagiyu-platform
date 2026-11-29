# Nagiyu Platform 開発ガイドライン

全機能計画から自動生成されます。最終更新日: [DATE]

## 使用中の技術スタック

- **言語**: TypeScript 5.x
- **ランタイム**: Node.js 22+
- **フレームワーク**: Next.js（Web）、AWS Lambda（Batch）
- **テスト**: Jest（ユニット）、Playwright（E2E）
- **CI/CD**: GitHub Actions
- **インフラ**: AWS（CDK）
- **パッケージ管理**: npm workspaces（モノレポ）

## プロジェクト構成

```text
nagiyu-platform/
├── libs/ui/            # Storybook のソース (共通 UI の実体は nagiyu-ui)
├── services/           # サービス固有パッケージ
│   └── {service}/
│       ├── core/       # ビジネスロジック（フレームワーク非依存）
│       ├── web/        # Next.js UI
│       └── batch/      # バッチ処理
├── infra/              # インフラ（AWS CDK）
├── configs/            # 共通設定（tsconfig.base、eslint.config.base）
└── docs/               # ドキュメント
```

共通ライブラリ (`@nagiyu/common`・`browser`・`react`・`nextjs`・`aws`・`ui`) は、パッケージごとのリポジトリ (nagiyu/nagiyu-common ほか) にあり、変更と publish もそちらで行う。

## コマンド

```bash
# テスト実行
npm run test --workspace @nagiyu/{package}
npm run test:coverage --workspace @nagiyu/{package}
npm run test:e2e --workspace {package}

# Lint / フォーマット
npm run lint --workspace @nagiyu/{package}
npm run format:check --workspace @nagiyu/{package}
npm run format --workspace @nagiyu/{package}

# ビルド（共通ライブラリは registry の @nagiyu/* を使うため、ルートではビルドしない）
npm run build --workspace {service-web}
```

## コードスタイル

### TypeScript

- `configs/tsconfig.base.json` を継承すること
- strict mode 必須
- 型定義は `types/` ディレクトリに集約
- クラスプロパティはコンストラクタパラメータで定義しない
- アクセス修飾子（public/private/protected）を必ず明示

### ESLint

- `configs/eslint.config.base.mjs` を継承すること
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
