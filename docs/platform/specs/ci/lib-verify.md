---
sources:
  - .github/workflows/reusable-lib-verify.yml
  - .github/workflows/ui-verify.yml
sources_hash: 03bc48993f6dbe1a5e956fbac3cacecd6c29f4b7c19e88387ef417245bcc7184
---

# libs/ui の PR 検証

`libs/ui` (Storybook のソース) の PR を検証するワークフロー。検査の本体は再利用ワークフロー `reusable-lib-verify.yml` が持ち、`ui-verify.yml` が、自分のトリガー (向き先のブランチと paths) を持ち、`workspace` と `display-name` を渡して呼ぶ。共通ライブラリの `@nagiyu/ui` 以外のパッケージは、パッケージごとのリポジトリで検証する。

## 起点

| 項目 | 内容 |
|---|---|
| イベント | `develop` または `integration/**` を向く PR |
| 絞り込み | 変更したファイルが、`libs/**`、`.github/actions/**`、`.node-version`、`package.json`、`package-lock.json` (`libs/package-lock.json` は `libs/**` に含まれる)、自分のワークフロー、`reusable-lib-verify.yml` のいずれかに当たると動く |
| 同じ PR の古い run | 新しい run が来たら打ち切る |

`master` 向けの PR では動かない。

### 入力と呼び出し元

| 入力 | 内容 |
|---|---|
| `workspace` | 検証するワークスペース名 |
| `display-name` | PR コメントの見出しに出す名前 |

`ui-verify.yml` は、`workspace` に `@nagiyu/ui`、`display-name` に `UI Library` を渡す。

## 処理

```mermaid
flowchart LR
    B[build] --> R[report]
    T[test] --> R
    C[coverage] --> R
    L[lint] --> R
    F[format-check] --> R
```

5 つの検査ジョブは並列に動く。いずれも共通イメージ `ci:base-v3` の上で、`libs/` を作業ディレクトリにして動く。`libs/` はサービスと別の npm プロジェクトで、独自の `package.json` と `package-lock.json` を持つ。

- build・test・coverage・format-check は、`libs/` で `npm ci` し、`libs/` の `npm run build` で全 lib を依存順にビルドしてから、対象のワークスペースを検査する。ルートの install は行わない。依存する lib の `dist` が無いとビルドやテストが解決に失敗するため、全 lib を先にビルドする。
- lint は、ルートの `npm ci` と `libs/` の `npm ci` の両方を行ってから、`libs/` の `npm run build` を流し、lint する。ESLint の設定 (`@nagiyu/eslint-config`) とプラグインはルートの install から読み、型の解決には `libs/` の install と `dist` が要るためである。
- npm のキャッシュのキーは、`libs/package-lock.json` (lint はルートの lock も) のハッシュで決める。

| ジョブ | 内容 |
|---|---|
| `Build Library` | `npm run build --workspace=<workspace>` |
| `Run Unit Tests` | `npm run test --workspace=<workspace>` |
| `Test Coverage Check` | `npm run test:coverage --workspace=<workspace>` |
| `Lint Code` | `npm run lint --workspace=<workspace>` |
| `Format Check` | `npm run format:check --workspace=<workspace>` |

カバレッジは、向き先 (`develop` か `integration/**` か) によらず毎回流す。[サービスの PR 検証](./service-verify.md)のような出し分けはない。

`report` ジョブは `if: always()` で、5 つのジョブの終了を待ち、`report-verify-results` で PR にコメントを投稿する。`fast-full` を渡さないので、見出しは `Verification` で、Fast と Full を出さない。表の作り方は[サービスの PR 検証](./service-verify.md)の「PR への結果報告」と同じである。

## 失敗したとき

検査ごとにジョブが分かれているので、PR のチェックの一覧で、落ちたジョブがそのまま検査の種類を表す。1 つが落ちても、ほかの 4 つは流れる。

## 理由

- **呼び出し元のファイルを薄くする**: ファイルは、トリガーと入力を渡すだけにとどめ、検査は 1 つの再利用ワークフローに持つ。
- **検査をジョブに分ける**: 落ちた検査を PR のチェックの一覧から見分けられる。
- **lint 以外はルートの install をしない**: libs の検査が、サービスの依存の変更に左右されず、libs の lock だけで再現できるようにするため。lint だけは、設定を共通の設定パッケージとしてルートに置いている都合で、ルートの install を使う。
