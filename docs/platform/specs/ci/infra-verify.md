---
sources:
  - .github/workflows/reusable-infra-verify.yml
  - .github/actions/list-service-workspaces/action.yml
  - .github/actions/list-service-workspaces/list.js
  - .github/workflows/infra-shared-verify.yml
sources_hash: fedccb15e41e056e839141455e7b66a854f4064e4e4c2ec0cb89f78e79690f34
---

# infra の検証

infra の CDK パッケージが、ビルド (tsc) と `cdk synth` を通ることを PR で確かめる再利用ワークフロー `reusable-infra-verify.yml`。lint、書式、ユニットテストは[サービスの PR 検証](./service-verify.md)の検査が受け持つので、ここでは扱わない。

## 起点

呼び出し元は次のとおり。

| 呼び出し元 | 対象 (`dirs`) | 報告 |
|---|---|---|
| サービスの verify の `infra-verify` ジョブ | サービスの infra ディレクトリ | サービスの verify の報告に含まれる |
| `infra-shared-verify.yml` | `infra/shared` | あり (見出しは Fast / Full を出し分けない) |

`infra-shared-verify.yml` は、サービスではない infra のために、検査 (`reusable-service-verify.yml`) と `reusable-infra-verify.yml` を並べて呼ぶ。`integration/**` と `develop` を向く PR で動き、`master` 向けでは動かない。

### 入力

| 入力 | 必須 | 既定値 | 内容 |
|---|---|---|---|
| `dirs` | 必須 | なし | 対象のディレクトリ (空白か改行で区切る)。ワークスペースそのものを指すと、その配下は拾わない |
| `synth-args` | 任意 | `--context env=dev` | synth の実行ごとの引数。空でない 1 行が synth 1 回にあたる |

## 処理

```mermaid
flowchart LR
    D[discover] --> C["check (infra のワークスペースごと)"]
```

### discover

`list-service-workspaces` を `mode: infra` で呼ぶ。先に `list.test.js` を `node --test` で流す。

対象は、location が `infra` または `infra/` 配下で、`dirs` のいずれかに当たり、`build` を持つワークスペースである。lint や test を持つかは見ない。`synth` を持つかも記録する。location 順に並べる。

### check

ワークスペースごとの matrix (`Infra (<ワークスペース名>)`)。`fail-fast: false` で、共通イメージ `ci:base-v3` の上で動く。

| 順 | 手順 | 流す条件 |
|---|---|---|
| 1 | 依存のインストール | 条件なし (最初の手順) |
| 2 | 対象のビルド (`npm run build`) | 前の手順が通れば |
| 3 | synth | 前の手順が通り、`synth` を持つ |

#### synth

`synth-args` の空でない行ごとに、`npm run synth --workspace=<ワークスペース名> -- <引数>` を流す。

- 行の先頭から続く `KEY=VALUE` の形の語は、環境変数として渡す。残りが `cdk synth` の引数になる
- 語は空白で分けるので、空白を含む値は渡せない (引用符で囲んでもまとまらない)
- 環境変数 `IMAGE_TAG=synth` を常に渡す。コンテナイメージを使うスタックは、`IMAGE_TAG` が無いと合成できない。合成だけで実在のイメージは参照しない
- 1 行も synth を流さなかったときは、検査したつもりにならないよう落ちる

呼び出し側は `synth-args` で、スタックが要る context や環境変数を渡す。`infra-shared-verify.yml` は、`DOMAIN_NAME=example.com --all --context env=dev` と、それに `--context accountScope=dev` を足した 2 行を渡し、prod アカウントと dev アカウントの両方の合成が通ることを確かめる。

## 失敗したとき

| 症状 | 原因と見方 |
|---|---|
| `discover` が `build を持つ infra のワークスペースが見つかりません` で落ちる | `dirs` が `infra/` 配下のどのワークスペースにも当たらないか、当たったワークスペースが `build` を持たない |
| `synth-args に synth の実行が 1 行もありません` | `synth-args` に空でない行がない |
| `Build` が落ちる | tsc のエラー |
| `Synthesize CDK stacks` が落ちる | スタックの合成に必要な context や環境変数が足りない。呼び出し側の `synth-args` で渡す |

## 理由

- **ワークスペースを `dirs` から導く**: ビルドと synth をワークフローごとに手で書くと、形がばらついて検査が漏れる。ディレクトリから導けば、infra のパッケージを足してもワークフローを書き換えずに済む。
- **lint などと分ける**: infra の検査は、lint や test を持つかによらず、ビルドできることと synth できることだけを見る。対象は `build` を持つかどうかで決める。
- **`dirs` がワークスペースを指すときは配下を拾わない**: `dirs` の指すディレクトリがワークスペースで、その配下にもワークスペースがあるとき、配下も拾うと巻き込む。拾わないことで、指したワークスペースだけを対象にできる。
