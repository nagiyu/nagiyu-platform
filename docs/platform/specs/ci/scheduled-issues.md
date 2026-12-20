---
sources:
  - .github/workflows/weekly-npm-check.yml
  - .github/actions/find-open-issue/action.yml
  - .github/actions/create-issue/action.yml
  - .github/workflows/scripts/prepare-npm-issue.py
  - .github/workflows/scripts/check-npm-outdated.sh
  - .github/workflows/scripts/check-npm-audit.sh
  - .github/workflows/scripts/check-duplicates.sh
  - .github/workflows/scripts/check-version-inconsistency.sh
  - .github/workflows/scripts/check-toolchain-range.mjs
  - .github/workflows/templates/weekly-npm-body.md
sources_hash: 2dc85ce512b384b7d2d5baf49c1771b38cd5c2ef4c0022d249e004d047bcc87f
---

# 定期の Issue 起票

決まった時刻に、調査や点検の作業を依頼する Issue を自動で起票する週次のワークフロー。npm の管理の 1 本がある。骨格は、重複の確認、本文の生成、起票の順である。週次のワークフローが使う検査スクリプトのうち、CI の共通イメージのタグの検査のテストは、PR で `weekly-npm-check-verify.yml` が流す。

## 起点

| ワークフロー | 起点 (cron) | 手動実行 |
|---|---|---|
| `weekly-npm-check.yml` | `17 18 * * 5` (毎週土曜 3:17 JST) | できる |

権限は、`issues: write` と `contents: read`。

## 処理

```mermaid
flowchart TD
    A["find-open-issue: 重複確認"] -->|open な Issue がある| S["飛ばす (Summary に既存の Issue を書く)"]
    A -->|ない| B["本文を生成する"]
    B --> C["create-issue: 起票する"]
    C --> D["claude ラベルを付ける"]
```

1. `find-open-issue` が、指定したラベルの open な Issue を 1 件探す。あれば `should_create` を `false` にし、Summary に既存の Issue の番号と URL を書いて、以降のステップを飛ばす。なければ `should_create` を `true` にする。
2. 本文を作る (下の「本文」)。
3. `create-issue` が、本文のファイルから `gh issue create` で起票し、Summary にタイトルと Issue の番号を書く。Assignee とマイルストーンは付けない (人が付ける)。
4. 起票のあとに別のステップで、ラベル `claude` を最後に 1 つだけ付ける (下の「`claude` ラベル」)。

日付は JST で決める。cron の時刻 (UTC の金曜 18:17) は、UTC では前日にあたる。

### 起票の中身

| 重複確認のラベル | 起票のラベル | タイトル |
|---|---|---|
| `weekly-check` | `dependencies`、`weekly-check`、その後に `claude` | `[NPM管理] <年>年第<週>週 パッケージ管理レポート (<日付>)` |

- `dependencies` と `weekly-check` を作らず、すでにある前提で動く。`claude` だけは、付ける前に `gh label create` で作る (すでにあってもエラーにしない。色 `5319e7`)。
- 週のタイトルの `<週>` は `date +%U` (日曜始まりの週番号) の値。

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
| `check-toolchain-range.mjs` | `@nagiyu/toolchain` の範囲の外に出た新しい版 (`outOfRange`。名前、`range`、`latest`)。取得や範囲の読み取りに失敗したものは `errors` に積み、1 つでもあれば `error` を `true` にする |
| `check-ci-image-tag.mjs` | このリポジトリの workflow が指す CI の共通イメージのタグのうち、公開済みの最新の版より古いもの (`stale`。ファイル、タグ、版、最新の版) と、判定できない参照 (`invalid`。ファイル、参照の文字列、理由)。検査を実行できなかったもの (タグの一覧の取得、workflow の読み取り) だけを `errors` に積み、1 つでもあれば `error` を `true` にする |

`check-ci-image-tag.mjs` は `check-toolchain-range.mjs` の後ろで実行する。

#### `claude` ラベル

起票は `create-issue` が `dependencies` と `weekly-check` を付けて行い、そのあと別のステップが、`create-issue` の出力の Issue の番号に `gh issue edit --add-label claude` で `claude` を付ける。権限は `issues: write` のままで足りる。`claude` が付くと、Issue の窓口 (Claude のセッション) が立つ。

#### `@nagiyu/toolchain` の範囲の外の判定

`check-toolchain-range.mjs` が、`packages/toolchain/package.json` を読んで判定する。外のリポジトリは道具を直接持たず `@nagiyu/toolchain` だけを入れるので、そちらの `npm outdated` は束ねた道具の新しいメジャーを挙げない。範囲を上げるかを決める材料を出す役目が、このリポジトリの週次チェックにある。ルートの `npm outdated` は、ルートが直接持つ道具の版を見るもので、`@nagiyu/toolchain` の範囲とは結び付いていない。

- 道具: `peerDependencies` の各道具について、`npm view <名前> dist-tags.latest` の版が範囲の上限以上なら出す。プレリリースの `latest` は比較から除く
- Node: `engines.node` の上限 (`>=A <B` の `B`) のメジャーと、`https://nodejs.org/dist/index.json` で `lts` が `false` でない最新の版のメジャーを比べ、`B` 以上なら出す (名前は `node`)

範囲の書き方は、`toolchain-peer-min.mjs` と同じ `^x.y.z`・`~x.y.z`・`^N`・`x.y.z` (完全一致) だけを受け、Node は `>=A <B` だけを受ける。上限 (その版を含まない) は次のとおり。

| 範囲の書き方 | 上限 |
|---|---|
| `^x.y.z` (x が 1 以上)、`^N` | 次のメジャー |
| `^0.y.z` (y が 1 以上) | `0.(y+1).0` |
| `^0.0.z` | `0.0.(z+1)` |
| `~x.y.z` | `x.(y+1).0` |
| `x.y.z` (完全一致) | その版の次のパッチ (その版だけが範囲に入る) |

テストでは、環境変数 `TOOLCHAIN_LATEST_FILE` (道具名から `latest` への JSON。`null` は取得失敗) と `NODE_INDEX_FILE` (Node の index の JSON) で、外部への呼び出しをファイルに差し替える。

#### CI の共通イメージの古いタグの判定

`check-ci-image-tag.mjs` が、このリポジトリの workflow が指す CI の共通イメージ (`ghcr.io/nagiyu/nagiyu-platform/ci`) のタグを、GHCR に公開済みのタグと比べる。イメージは `@nagiyu/toolchain` の版を変えずに作り直されることがあり、`@nagiyu/toolchain` の更新だけを機会にしていると、新しい版に替える機会を逃す。

```mermaid
flowchart TD
    A["workflow のディレクトリの *.yml / *.yaml を読む"] --> C["参照を集める"]
    B["GHCR のタグの一覧を取る"] --> D["種類ごとの最大の版にまとめる"]
    C --> E{"参照ごとに判定"}
    D --> E
    E -->|最新より古い| S["stale"]
    E -->|書き方が読めない / 指す種類や版が一覧に無い| I["invalid"]
    E -->|最新と同じ| N["出さない"]
```

参照の集め方は次のとおり。

- 見るのは、workflow のディレクトリ (`.github/workflows/`) の直下にある `*.yml` と `*.yaml` だけである。docs に直書きされたタグは見ない
- ファイルを行ごとのテキストとして読み、行頭 (空白を除く) が `#` の行は飛ばす
- `ghcr.io/nagiyu/nagiyu-platform/ci:` の出てくる 1 つずつを判定する (行単位ではない)。タグは `<種類>-v<整数>` の形で読み、`<種類>` には文字列 (英数字と `_`、`.`、`-`) か、`${{ ... }}` の式 (中に空白を含んでよい) を含むものを受ける
- 種類に式を含むものを「式の種類」、それ以外を「文字列の種類」とする
- この形に読めない参照 (版を式で書いたもの、版の後ろに文字が続くものなど) は、判定できない参照として `invalid` に積む。黙って飛ばさない。参照の文字列は、`ci:` の後ろから、式の外にある最初の空白・引用符・行末の手前までとする (式の中に `}` を含むものは、途中で切れることがある)

最新の版は、GHCR のタグの一覧を `<種類>-v<整数>` の形のタグに絞り、種類ごとの最大の版にまとめて決める。形の合うタグが 1 つも無ければ、検査を実行できなかったとして `errors` に積む。

| 参照 | 最新の版 | 一覧に当たるものが無いとき |
|---|---|---|
| 文字列の種類 | その種類の最大の版 | その参照を `invalid` に積む |
| 式の種類 | 参照の版のタグを持つ種類に絞り、それぞれの種類の最大の版のうち最小のもの | 参照の版のタグを持つ種類が無ければ、その参照を `invalid` に積む |

- 版がその参照の最新より小さいものを、古い参照として `stale` に出す。同じファイルの同じタグは 1 つにまとめる
- `invalid` も、同じファイルの同じ参照の文字列は 1 つにまとめる。`stale` と `invalid` は、ファイル名、タグ (参照の文字列) の順に並べる
- 参照が 1 つも無いことは、失敗にしない
- `invalid` は、workflow の参照ごとの問題であり、検査の実行の失敗ではない。`error` にせず、ほかの参照の判定を続ける

タグの一覧は、GHCR の匿名のトークン (`https://ghcr.io/token` の `repository:nagiyu/nagiyu-platform/ci:pull`) で、`https://ghcr.io/v2/nagiyu/nagiyu-platform/ci/tags/list` から取る。タイムアウトは 30 秒。

| 場面 | 出力 |
|---|---|
| タグの一覧の取得に失敗した、または形の合うタグが無い | `stale` は空。`errors` に理由を積む。`invalid` には、一覧が無くても分かる読めない書き方の参照だけを積む |
| workflow のディレクトリや、その中のファイルが読めない | `stale` と `invalid` は空。`errors` に理由を積む |
| 両方が起きた | 片方が失敗しても両方を試し、`errors` に workflow の読み取り、タグの一覧の順に積む |

どの場面でも exit 0 で 1 行の JSON を出す。テストでは、環境変数でタグの一覧 (JSON のファイル。中身が `null` なら取得の失敗) と workflow を探すディレクトリを差し替え、外部へ通信しない。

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

- 検出のサマリー表。脆弱性の深刻度ごとの件数、更新可能なパッケージの数、`@nagiyu/toolchain` の範囲の外の新しい版の数、CI の共通イメージの古いタグの参照の数、バージョン不整合と重複 devDependencies の件数を出す。CI の共通イメージの行は、判定できない参照があれば、その数を `（ほか判定できない参照 <数>）` で添える
- 検出対象: Critical、High、major 更新のパッケージ名。該当がなければ節ごと省略する
- `@nagiyu/*` の更新: 名前、`current` → `latest`、壊れる更新か。該当がないか取得に失敗したときは、節ごと省略する
- `@nagiyu/toolchain` の範囲の外の新しい版: 名前、範囲、`latest`。取得に失敗したものがあれば、その内容を `取得失敗` として並べる。該当も失敗もなければ、節ごと省略する
- CI の共通イメージの古いタグ: 古い参照 (ファイル、今のタグ、最新の版)、判定できない参照 (ファイル、参照の文字列、理由)、取得の失敗 (`取得失敗` と理由) を、この順に並べる。どれも無ければ、節ごと省略する
- 対応方針の行。Critical と High の有無で出し分ける。範囲の外の新しい版があれば、範囲を上げる Issue を、ラベルを付けずに nagiyu-platform に起票する対応が要る旨を足す。同じ道具の Issue がもう開いていれば立てない。範囲を上げるかは、週次の Issue では決めない。そのあとに、古い参照があれば workflow の `container:` のタグを節に書いた版に替える旨を、判定できない参照があれば公開済みのタグを指す読める形に直す旨を、この順に足す

- `npm outdated` と `npm audit` が実行に失敗した (出力が空か JSON として読めない) ときは、`error: true` を返す。本文の該当の件数は `取得失敗` と書き、対応方針に「一部のチェックが実行に失敗しています」を足す。0 件と区別するため。`check-toolchain-range.mjs` も、取得や範囲の読み取りに 1 つでも失敗すれば `error: true` を返し、同じ扱いにする。`check-ci-image-tag.mjs` も、タグの一覧の取得か workflow の読み取りに失敗すれば `error: true` を返し、同じ扱いにする (判定できない参照があれば、その数を添える)。判定できない参照だけのときは、失敗として扱わず、`取得失敗` にも「一部のチェックが実行に失敗しています」にもしない。
- 脆弱性が Critical か High で 1 件以上あれば、対応を推奨する行を書く。なく、かつ取得の失敗もなければ、検出されていない旨を書く。
- 検査の結果は件数と名前だけを載せ、`npm outdated` や `npm audit` を流し直せば得られる詳細は載せない。

### 週次の npm チェックのスクリプトのテスト (`weekly-npm-check-verify.yml`)

`check-ci-image-tag.mjs` のテスト (`node --test`) を、PR で流す。

| 項目 | 内容 |
|---|---|
| 起点 | `pull_request`。向き先は `develop` と `integration/**` |
| paths | `.github/workflows/scripts/check-ci-image-tag.mjs`、そのテスト (`.github/workflows/scripts/tests/check-ci-image-tag.test.mjs`)、`.github/workflows/weekly-npm-check-verify.yml` |
| 同時実行 | PR 番号を単位にし、同じ PR の古い run を打ち切る |
| ジョブ | `check` が、checkout のあと、ランナーの Node でテストを流す。`setup-node` は使わない。GHCR には触れない |

PR コメントでの報告はしない。

## 失敗したとき

| 場面 | 結果 |
|---|---|
| 同じラベルの open な Issue がある | 起票を飛ばす。失敗ではない。Summary に既存の Issue を書く |
| 本文の生成、起票の失敗 | その run が失敗する。再実行は手動で行う |
| `npm outdated`、`npm audit`、`check-toolchain-range.mjs`、`check-ci-image-tag.mjs` の実行や取得の失敗 | 失敗にしない。本文に `取得失敗` と書いて起票する |
| workflow の CI の共通イメージの参照を判定できない | 失敗にしない。本文の節に並べ、サマリーに件数を添え、対応方針に直し方の行を出して起票する |
| `weekly-npm-check-verify.yml` のテストの失敗 | その PR のチェックが落ちる |
| `prepare-npm-issue.py` の失敗 (検査の出力のデコードや JSON の解析ができない) | その run が失敗する |

## 確かめること

| 成り立つこと | 担保する場所 |
|---|---|
| workflow の中の CI の共通イメージの参照を、種類が文字列のものも、空白を含む式のものも集める | ユニットテスト |
| 行頭が `#` のコメント行の参照は数えない | ユニットテスト |
| 種類が文字列の参照は、その種類の最新の版より古ければ古い参照として出し、同じ版なら出さない | ユニットテスト |
| 種類が式の参照は、その参照の版のタグを持つ種類がそろって出ている最新の版より古ければ出し、その版のタグを持たない種類には引きずられない | ユニットテスト |
| 一部の種類だけが新しい版に出ているとき、その種類以外の文字列の参照には新しい版を知らせない | ユニットテスト |
| 古い参照と判定できない参照は、それぞれ同じファイルの同じタグ (参照の文字列) を 1 つにまとめ、ファイル名、タグの順に並ぶ | ユニットテスト |
| タグの一覧の取得に失敗したとき、失敗として返し、古い参照は空になるが、読めない書き方の参照は判定できない参照に積まれる | ユニットテスト |
| タグの一覧に種類と版の形のタグが無いとき、失敗として返す | ユニットテスト |
| 文字列の種類が一覧に無いとき、その参照は判定できない参照に積まれ、失敗にならず、ほかの参照の判定は続く | ユニットテスト |
| workflow のディレクトリが読めないとき、失敗として返し、古い参照と判定できない参照は空になり、タグの一覧も取りに行って、両方が失敗すれば読み取り、タグの一覧の順に理由が積まれる | ユニットテスト |
| 種類が式の参照で、その参照の版のタグを持つ種類が一覧に無いとき、その参照は判定できない参照に積まれ、失敗にならない | ユニットテスト |
| 版を式で書いたものや版の後ろに文字が続くものなど、読めない書き方の参照は、出てくる 1 つずつ判定できない参照に積まれ、同じ行に読める参照があっても積まれ、失敗にならない | ユニットテスト |
| 参照が 1 つも無いとき、失敗にしない | ユニットテスト |
| スクリプトを実行すると、外部への呼び出しを差し替えた状態で、exit 0 で 1 行の JSON を出す | ユニットテスト |
| 本文のサマリー表・節・対応方針の行に、古い参照と判定できない参照が載り、実行の失敗のときだけ `取得失敗` と書き、判定できない参照は失敗として扱わない | 担保なし (手元で `prepare-npm-issue.py` に検査の出力を環境変数で与えて流し、本文を見る。週次のワークフローの手動実行は、本物の Issue を立てて窓口を呼ぶので使わない) |

## 理由

- 重複確認は、同じ作業の Issue が open のまま積み上がらないようにする。open な Issue が残っているうちは、新しく起票しない。
- 重複確認を別のジョブに分けるのは、`npm ci` などの重い処理の前に判定し、既存の Issue があれば後続のジョブごと飛ばすため。
- 日付を JST で決めるのは、週次の実行時刻 (UTC の金曜 18:17) が、UTC では JST の日付の前日にあたるため。
- `npm outdated` や `npm audit` が失敗したとき 0 件として報告しないのは、本文が「問題なし」に見えてしまうため。
- `check-toolchain-range.mjs` が失敗しても exit 0 で JSON を出すのは、他の検査と同じく、本文で `取得失敗` と知らせて起票まで進めるため。
- 範囲の外の新しい版は、本文に出すだけにする。範囲を上げるかは、着手可能なタイミングを含めて人が決めるため。
- CI の共通イメージのタグの検査は、別のワークフローに分けず、週次の npm チェックに足す。各リポジトリの週次の npm チェック (nagiyu-workflows の `npm-weekly-check`) がすでに npm の外の参照の古さを見ており、同じ種類の検査を足す前例があるため。分けると、定期のワークフロー・Issue・重複確認が 1 本増える。
- イメージの最新の版は、`.github/ci-image/VERSION` ではなく GHCR のタグの一覧から取る。使う側が替えられるのは公開済みのタグだけで、`VERSION` は develop に入っても公開に失敗すればタグが無いため。GHCR のタグの一覧は匿名で読める。
- 最新の版を種類ごとに見るのは、公開が種類ごとに成否が分かれ、出ていないタグへ替えるよう知らせないため。式の種類の参照で、参照の版のタグを持つ種類に絞るのは、作るのをやめた古い種類に引きずられないため。`integration/**` での手動実行でできたタグは見分けない。公開の手順に反する操作だからである。
- 見るのはイメージのタグだけで、GitHub Actions の action の版など、ほかの npm の外の版は見ない。今知らせが要ると分かっているのはイメージのタグだけであるため。
- 読めない書き方の参照や、一覧に無いタグを指す参照を黙って飛ばさず `invalid` に出すのは、検査の外に落ちた参照に気づけるようにするため。実行の失敗として扱わないのは、検査そのものは実行できており、問題が参照ごとにあるため。サマリーに件数を添えるのは、判定できない参照だけの週に、表が 0 件で問題なしに見えないため。
- `check-ci-image-tag.mjs` のテストを専用の `weekly-npm-check-verify.yml` で流すのは、単独の検査スクリプトが自分の verify でテストを流す作りに沿うため。`toolchain-verify.yml` は、範囲の読み方を下限のスクリプトと共有するスクリプトのテストを流すもので、`@nagiyu/toolchain` と関係の無いこのスクリプトは載せない。`ci-image-build.yml` の paths を広げると、イメージの PR の版の確認が走るため、そこにも載せない。verify の振る舞いはテストを流すだけなので、文書を分けずここに置く。
- `claude` を別のステップで最後に付けるのは、ラベル付きのイベントがラベル 1 つにつき 1 回飛び、トリガーのフィルターが Issue に付いているラベル全体を見るため。`create-issue` に一緒に渡すと窓口が複数立つ。
- Assignee とマイルストーンを付けないのは、人が付けるため。
