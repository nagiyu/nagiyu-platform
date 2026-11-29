---
sources:
  - package.json
sources_hash: 35b50e77c79784878b476c94d1d87be8a799aead5bc4875a40cc73d88c91eaec
---

# モノレポの構成の規約

npm workspaces によるモノレポの、ディレクトリ・パッケージ名・ワークスペースの形と、サービスを足すときの決まり。各パッケージの責務と依存の方向は [アーキテクチャの規約](./architecture.md)、ワークフローの足し方は [ワークフローの規約](./workflows.md) にある。

## ワークスペース

### ワークスペースは、ルートの `package.json` の `workspaces` に載る場所に置く

載らないパッケージは npm の対象にならず、依存の解決も `npm run --workspaces` の一括実行も効かない。CI が検査の対象を決めるときも `workspaces` を展開して読む ([サービスの PR 検証](../specs/ci/service-verify.md))。載せる場所は次のとおり。

| 場所 | 置くもの |
|---|---|
| `services/<service>/core`、`web`、`batch` | サービスのパッケージ |
| `services/<service>/lambda/*` | 1 つのサービスの中の Lambda ごとのパッケージ。今は quick-clip だけが持つ |
| `services/tools` | tools は 1 つのパッケージで、core・web・batch に分けない |
| `infra`、`infra/*` | CDK |
| `docs-site` | docs の公開サイト |

`workspaces` には、実在しない場所のパターン (`web-*`、`batch-*`、`api`) も並んでいるが、使っているサービスはない。

### `libs/ui` は、ルートの `workspaces` に載せない

`libs/` に置くのは `libs/ui` だけで、ルートとは別の、独立した npm プロジェクトである。共通 UI の実体は nagiyu/nagiyu-ui にあり、サービスは npm の `@nagiyu/ui` に依存する。ここに残すのは、nagiyu-ui が Storybook のデプロイを引き継ぐまでの、Storybook のソースとしてである。今の版のまま置くだけで更新しないため、ルートの依存の解決に混ぜない。混ぜると、サービスの lockfile とビルドの入力に、更新しないソースの依存が入り込む。

## ディレクトリ名

### ディレクトリ名は小文字のケバブケースにする

例: `codec-converter`、`share-together`。ディレクトリ名からパッケージ名を導くため、npm のパッケージ名に使える小文字にそろえる。サービスの下の役割は、`core`・`web`・`batch` の名前にする。quick-clip だけは、Lambda ごとのパッケージを `lambda/<name>` に置く。

## パッケージ名

### パッケージ名は `@nagiyu/` で始める

| 場所 | パッケージ名 |
|---|---|
| `services/<service>/core`、`web`、`batch` | `@nagiyu/<service>-core`、`@nagiyu/<service>-web`、`@nagiyu/<service>-batch` |
| `services/quick-clip/lambda/<name>` | `@nagiyu/quick-clip-lambda-<name>` |
| `services/tools` | `@nagiyu/tools` |
| `infra` | `@nagiyu/infra` |
| `infra/<name>` | `@nagiyu/infra-<name>` |
| `docs-site` | `@nagiyu/docs-site` |

例外として、admin の web は `@nagiyu/admin` である。

名前をディレクトリから導ける形にそろえると、CI や `--workspace` での指定が推測できる。ワークフローではパス (`services/hoge`) ではなく、このパッケージ名で指定する ([ワークフローの規約](./workflows.md))。

## ビルド

### ルートでは、ワークスペースを指定して個別にビルドする

`npm run build --workspaces` は使わない。依存順ではなくワークスペースの定義順に実行され、依存先のビルド成果物がない状態でビルドが始まって失敗するためである。`npm run build --workspace=@nagiyu/hoge` のように個別に流す。

共通ライブラリ (`@nagiyu/common` ほか) は、registry からビルド済みで入るため、このリポジトリではビルドしない。例外は `libs/ui` で、検査と Storybook のために `libs/ui` の中だけでビルドする。サービスはこのビルドを使わず、registry の版を使う。依存の方向は [アーキテクチャの規約](./architecture.md) にある。

## 足すときの決まり

### サービスを足したら、サービスの規約に沿ったパッケージを用意する

- パッケージを [アーキテクチャの規約](./architecture.md) の責務で分け、名前を上の表にそろえる。
- パッケージには、検査に必要な npm scripts を [設定ファイルの規約](./configs.md) の標準スクリプト名で用意する。
- 検証・デプロイのワークフローを足す手順は [ワークフローの規約](./workflows.md) にある。
