---
sources:
  - .github/workflows/weekly-blog-article.yml
  - .github/workflows/weekly-exploratory-test.yml
  - .github/workflows/weekly-npm-check.yml
  - .github/workflows/weekly-refactoring-check.yml
  - .github/actions/find-open-issue/action.yml
  - .github/actions/create-issue/action.yml
  - .github/workflows/scripts/prepare-issue-body.sh
  - .github/workflows/scripts/prepare-npm-issue.py
  - .github/workflows/scripts/check-npm-outdated.sh
  - .github/workflows/scripts/check-npm-audit.sh
  - .github/workflows/scripts/check-duplicates.sh
  - .github/workflows/scripts/check-version-inconsistency.sh
  - .github/workflows/templates/weekly-npm-body.md
sources_hash: 9490046b1c71406539a43c9d0fc2c17ea23a273ea69539aa761df4e92fae1a2e
---

# 定期の Issue 起票

決まった時刻に、調査や点検の作業を依頼する Issue を自動で起票する週次のワークフロー 4 本。ブログ記事、探索的テスト、npm の管理、リファクタリングの調査がある。どれも同じ骨格 (重複の確認、本文の生成、起票) で、起票のラベルと本文の作り方だけが違う。

## 起点

| ワークフロー | 起点 (cron) | 手動実行 |
|---|---|---|
| `weekly-blog-article.yml` | `17 18 * * 5` (毎週土曜 3:17 JST) | できる |
| `weekly-exploratory-test.yml` | 同上 | できる |
| `weekly-npm-check.yml` | 同上 | できる |
| `weekly-refactoring-check.yml` | 同上 | できる |

権限は、どれも `issues: write` と `contents: read`。

## 処理

```mermaid
flowchart TD
    A["find-open-issue: 重複確認"] -->|open な Issue がある| S["飛ばす (Summary に既存の Issue を書く)"]
    A -->|ない| B["本文を生成する"]
    B --> C["create-issue: 起票する"]
```

1. `find-open-issue` が、指定したラベルの open な Issue を 1 件探す。あれば `should_create` を `false` にし、Summary に既存の Issue の番号と URL を書いて、以降のステップを飛ばす。なければ `should_create` を `true` にする。
2. 本文を作る (ワークフローごとに違う。下の表)。
3. `create-issue` が、本文のファイルから `gh issue create` で起票し、Summary にタイトルと Issue の番号を書く。Assignee とマイルストーンは付けない (人が付ける)。

日付は JST で決める。cron の時刻 (UTC の金曜 18:17) は、UTC では前日にあたる。

### ワークフローごとの違い

| ワークフロー | 重複確認のラベル | 起票のラベル | タイトル | 本文の作り方 | ラベルの作成 |
|---|---|---|---|---|---|
| `weekly-blog-article.yml` | `blog-article` | `blog-article` | `[Blog] 技術ブログ記事追加 (<日付>)` | テンプレートの置換 | する (色 `0075ca`) |
| `weekly-exploratory-test.yml` | `exploratory-test` | `exploratory-test` | `[Exploratory] 探索的テスト (<日付>)` | テンプレートの置換 | する (色 `5319e7`) |
| `weekly-refactoring-check.yml` | `code-consolidation` | `refactoring`、`code-consolidation` | `[Refactoring] コード共通化調査 (<日付>)` | テンプレートの置換 | しない |
| `weekly-npm-check.yml` | `weekly-check` | `dependencies`、`weekly-check` | `[NPM管理] <年>年第<週>週 パッケージ管理レポート (<日付>)` | 検査の結果をテンプレートに埋める | しない |

- ラベルを作る 2 本は、起票の前に `gh label create` でラベルを作る。すでにあってもエラーにしない (`|| true`)。説明は、`blog-article` が「ブログ記事追加タスク」、`exploratory-test` が「週次の探索的テスト」。
- ラベルを作らない 2 本は、ラベルがすでにある前提で動く。
- 週のタイトルの `<週>` は `date +%U` (日曜始まりの週番号) の値。

### テンプレートの置換 (blog、exploratory、refactoring)

`prepare-issue-body.sh <テンプレートのパス>` が、テンプレートの `{{NEXT_DATE}}` と `{{CREATE_TIME}}` を置換して標準出力に書く。

| 置換する語 | 値 |
|---|---|
| `{{NEXT_DATE}}` | 次の土曜日 (JST。`date -d "next saturday"`)。環境変数が未指定なら `未定` |
| `{{CREATE_TIME}}` | 起票の日時 (JST、`<日付> <時刻> JST`)。環境変数が未指定なら今の JST |

起票後の Summary に「次回作成予定」として `NEXT_DATE` を書く。

### npm の管理 (`weekly-npm-check.yml`)

重複確認と、npm の検査を別のジョブに分ける。

| ジョブ | 内容 |
|---|---|
| `duplicate-check` | `.github/actions` だけを取得し、`find-open-issue` (`weekly-check`) で確認する。出力に `should_create` を持つ |
| `npm-check` | `duplicate-check` が `should_create == 'true'` のときだけ動く。ランナーの上で、`.node-version` の版の Node を入れる (`setup-node` の `skip-setup-node` は付けない) |

検査スクリプトを順に実行する。どれも 1 行の JSON を出力し、ワークフローはそれを Base64 にして次のステップに渡す。

| スクリプト | 出力 |
|---|---|
| `check-npm-outdated.sh` | 更新可能なパッケージの数 (`count`)、メジャー更新の数と名前 (`majorCount`、`majorPackages`)。`@nagiyu/*` はこれらに含めず、別に `nagiyuCount`、`nagiyuBreakingCount`、`nagiyuPackages` (名前、`current`、`latest`、壊れる更新か) を出す |
| `check-npm-audit.sh` | 脆弱性の深刻度ごとの数、`critical` と `high` のパッケージ名 |
| `check-duplicates.sh` | ルート以外の `package.json` の 3 か所以上で使われている `devDependencies` のパッケージの数 (`count`) |
| `check-version-inconsistency.sh` | 複数のバージョンが混在するパッケージの数 (`count`)。全 `package.json` の `dependencies` と `devDependencies` が対象 |

#### `@nagiyu/*` の更新の判定

`npm outdated --json` の `current` と `latest` を比べ、`latest` のほうが新しいものを出す。`wanted` は使わない。`wanted` は範囲の中の最大の版なので、`^0.1.1` の外にある `0.2.0` を拾えないためである。

| `current` → `latest` | 扱い |
|---|---|
| メジャー版が違う | 壊れる更新 |
| `current` が 0.x で、マイナー版が違う | 壊れる更新 |
| それ以外 (パッチ版だけの違い、1.x 以降のマイナー版の違い) | 壊れない更新 |

0.x の間はマイナー版を上げる変更が壊れる変更になる (共通ライブラリの版の付け方がそうなっている)。メジャー版の数字だけを比べる判定では拾えないため、`@nagiyu/*` だけこの扱いにする。

#### 本文

`prepare-npm-issue.py` が、これらをデコードして `weekly-npm-body.md` に埋める。本文は次からなる。

- 検出のサマリー表。脆弱性の深刻度ごとの件数、更新可能なパッケージの数、バージョン不整合と重複 devDependencies の件数を出す
- 検出対象: Critical、High、major 更新のパッケージ名。該当がなければ節ごと省略する
- `@nagiyu/*` の更新: 名前、`current` → `latest`、壊れる更新か。該当がないか取得に失敗したときは、節ごと省略する
- 対応方針の行。Critical と High の有無で出し分ける

- `npm outdated` と `npm audit` が実行に失敗した (出力が空か JSON として読めない) ときは、`error: true` を返す。本文の該当の件数は `取得失敗` と書き、対応方針に「一部のチェックが実行に失敗しています」を足す。0 件と区別するため。
- 脆弱性が Critical か High で 1 件以上あれば、対応を推奨する行を書く。なく、かつ取得の失敗もなければ、検出されていない旨を書く。
- 検査の結果は件数と名前だけを載せ、`npm outdated` や `npm audit` を流し直せば得られる詳細は載せない。

## 失敗したとき

| 場面 | 結果 |
|---|---|
| 同じラベルの open な Issue がある | 起票を飛ばす。失敗ではない。Summary に既存の Issue を書く |
| 本文の生成、起票の失敗 | その run が失敗する。再実行は手動で行う |
| `npm outdated` または `npm audit` の実行の失敗 | 失敗にしない。本文に `取得失敗` と書いて起票する |
| `prepare-npm-issue.py` の失敗 (検査の出力のデコードや JSON の解析ができない) | その run が失敗する |

## 理由

- 重複確認は、同じ作業の Issue が open のまま積み上がらないようにする。open な Issue が残っているうちは、新しく起票しない。
- `weekly-npm-check.yml` だけ重複確認を別のジョブに分けるのは、`npm ci` などの重い処理の前に判定し、既存の Issue があれば後続のジョブごと飛ばすため。
- 日付を JST で決めるのは、週次の実行時刻 (UTC の金曜 18:17) が、UTC では JST の日付の前日にあたるため。
- `npm outdated` や `npm audit` が失敗したとき 0 件として報告しないのは、本文が「問題なし」に見えてしまうため。
- Assignee とマイルストーンを付けないのは、人が付けるため。
