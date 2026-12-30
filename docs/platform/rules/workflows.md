---
sources: []
---

# ワークフローを書くときの規約

`.github/workflows/` にワークフローを足す・直すときの規則と、その理由。ワークフローごとの振る舞いは CI の仕様 (`docs/platform/specs/ci/` 配下) にある。強制している設定ファイルはなく、レビューで守らせるため、出典は持たない。

## 検証の単位と名前

### 検証の対象ごとに専用のワークフローを作り、ファイル名を `{target}-verify.yml` にする

例: `docs-verify.yml`、`node-version-verify.yml`。PR のチェックとコメントを対象ごとに分けて見せるためである。1 本にまとめると、どの対象が落ちたかが見えず、無関係な対象の検査を待たされる。

### 検査の中身は、向き先のブランチによらずそろえる

`integration/**` 向けでも `develop` 向けでも、同じ検査を流す (カバレッジのしきい値、全体の lint と書式、3 デバイスの E2E)。向き先で軽い検査と重い検査を出し分けると、軽い側で通ったものが、重い側で初めて落ちる。`integration` には複数の Issue の変更が積まれるため、develop へ出す段で落ちると、どの変更が原因かを切り分け直すことになる。

向き先で分けてよいのは、未実装の文書 (`unimplemented: true`) の禁止だけにする。未実装の仕様は integration の上で書くため、develop と master 向けでだけ禁止する ([docs の書き方](./docs.md))。

### 向き先のブランチで検査を出し分けるときは、1 本のワークフローの中で行う

`{target}-verify.yml` を向き先ごとに分けない。ファイルを 2 本に分けると、片方だけが直されて検査の中身がずれるためである。出し分けは向き先のブランチ (`github.base_ref`) を見て行う。

### 検査は手で並べず、対象を網羅する書き方にする

ワークスペースを手で並べると、並べ忘れたパッケージが検査から漏れる。全ワークスペースを対象にする検査は、ルートの npm scripts (`npm run lint`、`npm run format:check`) が `--workspaces --if-present` で網羅する。

### PR コメントの報告は `report-verify-results` を使い、スクリプトをコピーしない

スクリプトをコピーすると、修正が一部のワークフローにしか入らない。`report` ジョブは次を守る。

- `if: always()` を付ける。落ちたジョブがあっても報告するため。
- `needs` に全ジョブを並べる。結果を渡すためではなく、全ジョブの終了を待つため。
- `permissions` に `actions: read` を付ける。action が同じ試行のジョブ一覧を API で読むため。

PR コメントで報告する verify に適用する。報告するのは `all-verify.yml` である。ほかの verify (`ci-image-tag-verify.yml`、`docs-structure-verify.yml`、`docs-verify.yml`、`node-version-verify.yml`、`workflow-paths-verify.yml`) は報告しない。

## トリガーと paths

### 検証は PR をトリガーにし、`develop` と `integration/**` を対象にする

```yaml
on:
  pull_request:
    branches:
      - integration/**
      - develop
```

`master` を持つリポジトリでは、`release` と `master` も対象に足す。足さないと、版上げの PR と `master` 向けの PR で検証が走らない。

デプロイの前に PR で検査を済ませ、マージ後のデプロイ失敗を減らすため。

向き先が違うものがある。

| ワークフロー | 向き先 |
|---|---|
| `all-verify.yml` | `develop` (`integration/**` は対象外) |
| `ci-image-tag-verify.yml`、`docs-structure-verify.yml`、`docs-verify.yml`、`node-version-verify.yml`、`workflow-paths-verify.yml` | `integration/**`、`develop` |
| `ci-image-build.yml` | PR は `integration/**` と `develop`。`develop` への push と手動実行でも動く (イメージの公開のため) |


### 検証の paths は、取りこぼさない側に倒す

paths から漏れた変更では、検証が走らないだけで CI は赤くならない。漏れに気づける仕組みがないため、迷ったら入れる。paths を持つ検証には、対象そのものに加えて次を入れる。

| paths | 理由 |
|---|---|
| 使う composite action (`.github/actions/<名前>/**`) | action の変更が検証に効く。action の中で使う別の action も並べる |
| `.github/scripts/**`、`.github/workflows/scripts/` の使うスクリプト | composite action やワークフローが呼ぶスクリプト |
| `.node-version` | Node のバージョンを決めるファイル |
| `package.json`、`package-lock.json` | 依存の変更 (依存を入れる検証のみ) |
| 自分のワークフロー | ワークフロー自体 |
| 呼んでいる再利用ワークフロー (`reusable-*.yml`) | 直したときに、呼び出し側の検証が走らないと検証から漏れる |

### デプロイは push をトリガーにし、変更があったときだけ動かす

マージ後に自動で公開するため。paths は、そのワークフローが依存する共有のものを含める。

| paths | 理由 |
|---|---|
| `.node-version` | `setup-node` がこのファイルで Node のバージョンを決める |
| 自分のワークフロー | ワークフロー自体 |
| 使う composite action (`.github/actions/<名前>/**`) | 使うものだけを個別に並べる。action の中で使う別の action も並べる |

検証と違い、`.github/actions/**` 全体は持たない。関係のない action を直しただけで、デプロイが走るのを避けるためである。

理由は、検証との違いにある。検証は、デプロイの手順を動かさず、成果物も出さない。そのため、これらの共有のものの変更がデプロイを壊していても、検証では気づけない。デプロイの paths に含めなければ、次に別の変更でデプロイされたときに初めて壊れが表に出る。

### paths の漏れは検査が落とす

`check-workflow-paths.mjs` (`workflow-paths-verify.yml`) が、`paths` を持つ workflow から次を導き、`paths` のどのパターンにも当たらないものを落とす。

- 使う composite action (action の中で使う別の action も辿る)、呼ぶ reusable workflow
- `.github/scripts/` と `.github/workflows/scripts/` のスクリプトの参照
- `node-version-file: .node-version` の参照
- `paths` に `infra/<x>/**`・`services/<x>/**` がある場合、その配下の tsconfig の `extends` の継承元

意図して外すものは、スクリプトの `EXCLUSIONS` に理由つきで持つ。`.github/actions/<使うもの>/**` を並べるときは、action の中で使う別の action も並べる。導き方と失敗の扱いは [workflow の paths の漏れの検査](../specs/ci/workflow-paths-verify.md) にある。

デプロイの paths から外してよいのは、そのワークフローが使わないものだけである。

| ワークフロー | 持たないもの |
|---|---|
| `docs-pages-deploy.yml` | `package.json`、`package-lock.json`、`.github/actions` 配下すべて (`docs/**` と `docs-site/**` を持つ) |

## concurrency

### 検証は PR 単位で打ち切る

```yaml
concurrency:
    group: ${{ github.workflow }}-${{ github.event.pull_request.number || github.ref }}
    cancel-in-progress: true
```

同じ PR の古いコミットに対する検証は結果を使わないため、新しい run が来たら打ち切って CI の資源を節約する。

### デプロイは直列にし、打ち切らない

```yaml
concurrency:
    group: pages
    cancel-in-progress: false
```

`docs-pages-deploy.yml` は GitHub Pages の仕組みに合わせ、`group: pages` を使う。進行中の公開は、途中で打ち切ると壊れた状態になりうるため止めない。待機できる run はグループごとに 1 つで、新しい run が来ると古い待機中の run はキャンセルされる。最後に push した資材が最後にデプロイされる (後勝ち) 挙動は保たれる。

## 権限

### ワークフローごとに `permissions` を明示し、リポジトリの設定は読み取りだけのままにする

リポジトリの Workflow permissions の設定は、既定の読み取りだけにしておく。書き込みが要るワークフローは、要る権限だけを、自分の `permissions` に書く。設定の側で広く許すと、どのワークフローが何を書けるのかを、ファイルから読めなくなる。権限を足す変更も、PR のレビューを通らなくなる。

- 書き込みが要らないワークフローにも、`permissions` を書く (`contents: read` など)。既定に頼っているのか、意図して絞っているのかを、読む側が迷わないためである。
- Actions に PR を作らせる・承認させる設定 (Allow GitHub Actions to create and approve pull requests) は、使わない。PR を出すのは、人か Claude のセッションである。
- reusable workflow が、呼ぶ側に求める権限 (npm の publish の `id-token: write` など) は、その workflow を持つリポジトリの README に書く。

この決まりは、nagiyu-platform の外のリポジトリのワークフローにも当てる。

## ジョブの書き方

### ワークスペースはパッケージ名 (`@nagiyu/hoge`) で指定し、パス (`services/hoge`) では指定しない

```yaml
# NG
- run: npm run test --workspace=services/hoge

# OK
- run: npm run test --workspace=@nagiyu/hoge
```

パスより明示的で、ディレクトリを動かしたときにも壊れない。

### ビルドは依存順に流す

`npm run build --workspace=@nagiyu/hoge` のように個別に流し、`npm run build --workspaces` は使わない。ビルド順の決まり方と理由は [モノレポの構成の規約](./monorepo.md) にある。

### PR のターゲットブランチは文脈に合わせて参照する

ジョブの `if:` では `github.base_ref` で参照する (`github.ref` ではない)。`actions/github-script` のスクリプトの中では `github` が API クライアントを指し、`github.base_ref` が undefined になるため、`context.payload.pull_request.base.ref` を使う。

## 新しい検証を足す手順

1. `{target}-verify.yml` を作る。
2. 検査をかけたいものは、そのパッケージに npm scripts (`lint`、`format:check`、`test`、`test:coverage`) を用意する。用意しなければ、その検査はかからない。**漏れても CI は赤くならない**ため、新しいパッケージには `lint`・`format:check`・`test`・`test:coverage` を揃えるのを基本とする。
3. 検証の paths を決める (上の「トリガーと paths」)。`workflow-paths-verify.yml` が漏れを検査する。

各ワークフローの振る舞いは [CI 共通イメージのビルドと公開](../specs/ci/ci-image-build.md)、[Node のメジャー版の一致の検査](../specs/ci/node-version-verify.md)、[workflow の paths の漏れの検査](../specs/ci/workflow-paths-verify.md)、[全体の lint と format の検査](../specs/ci/all-verify.md)、[docs の検査と公開](../specs/ci/docs.md)、[道具の版のパッケージの検証と公開](../specs/ci/toolchain.md)、[定期の Issue 起票](../specs/ci/scheduled-issues.md) にある。
