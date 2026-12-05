---
sources:
  - package.json
sources_hash: c1d3245ab6220e37f7fd6fb078688a2a9c2b9f619d2c683ec6279b34dcb7cfd6
---

# モノレポの構成の規約

npm workspaces によるモノレポの、ディレクトリ・パッケージ名・ワークスペースの形と、サービスを足すときの決まり。各パッケージの責務と依存の方向は [アーキテクチャの規約](./architecture.md)、ワークフローの足し方は [ワークフローの規約](./workflows.md) にある。

## ワークスペース

### ワークスペースは、ルートの `package.json` の `workspaces` に載る場所に置く

載らないパッケージは npm の対象にならず、依存の解決も `npm run --workspaces` の一括実行も効かない。CI が検査の対象を決めるときも `workspaces` を展開して読む ([サービスの PR 検証](../specs/ci/service-verify.md))。載せる場所は次のとおり。

| 場所 | 置くもの |
|---|---|
| `services/<service>/core`、`web`、`batch` | サービスのパッケージ |
| `infra`、`infra/*` | CDK |
| `docs-site` | docs の公開サイト |

npm に出す `@nagiyu/toolchain` (`packages/toolchain/`) は、ワークスペースにしない。理由は [npm パッケージの管理の規約](packages.md) にある。

`workspaces` には、実在しない場所のパターン (`web-*`、`batch-*`、`api`) も並んでいるが、使っているサービスはない。

## ディレクトリ名

### ディレクトリ名は小文字のケバブケースにする

例: `dev-sync`、`stock-tracker`。ディレクトリ名からパッケージ名を導くため、npm のパッケージ名に使える小文字にそろえる。サービスの下の役割は、`core`・`web`・`batch` の名前にする。

## パッケージ名

### パッケージ名は `@nagiyu/` で始める

| 場所 | パッケージ名 |
|---|---|
| `services/<service>/core`、`web`、`batch` | `@nagiyu/<service>-core`、`@nagiyu/<service>-web`、`@nagiyu/<service>-batch` |
| `infra` | `@nagiyu/infra` |
| `infra/<name>` | `@nagiyu/infra-<name>` |
| `docs-site` | `@nagiyu/docs-site` |

例外として、admin の web は `@nagiyu/admin` である。

名前をディレクトリから導ける形にそろえると、CI や `--workspace` での指定が推測できる。ワークフローではパス (`services/hoge`) ではなく、このパッケージ名で指定する ([ワークフローの規約](./workflows.md))。

## ビルド

### ルートでは、ワークスペースを指定して個別にビルドする

`npm run build --workspaces` は使わない。依存順ではなくワークスペースの定義順に実行され、依存先のビルド成果物がない状態でビルドが始まって失敗するためである。`npm run build --workspace=@nagiyu/hoge` のように個別に流す。

共通ライブラリ (`@nagiyu/common` ほか) は、registry からビルド済みで入るため、このリポジトリではビルドしない。依存の方向は [アーキテクチャの規約](./architecture.md) にある。

## 足すときの決まり

### サービスを足したら、サービスの規約に沿ったパッケージを用意する

- パッケージを [アーキテクチャの規約](./architecture.md) の責務で分け、名前を上の表にそろえる。
- パッケージには、検査に必要な npm scripts を [設定ファイルの規約](./configs.md) の標準スクリプト名で用意する。
- 検証・デプロイのワークフローを足す手順は [ワークフローの規約](./workflows.md) にある。
