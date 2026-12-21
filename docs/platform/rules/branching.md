---
sources: []
---

# ブランチの規約

ブランチの種類と、それぞれに入れるものの規則と、その理由。ブランチとデプロイの対応は各デプロイのワークフローの `on` にあるが、ブランチの使い方の規則そのものを強制する設定ファイルはないため、出典は持たない。

nagiyu-platform とテンプレート (nagiyu-template、nagiyu-package-template、nagiyu-service-template) は、master も版も持たず、dev 環境に出る資材も無い。この 2 種類は integration もロックも使わず、作業ブランチから develop へ直接 PR を出す。develop に入った時点が正になる。サービス・基盤・部品のリポジトリは、develop と master を持ち、版ごとの `integration/vX.Y.Z` を経由して出す。「統合ブランチ」「リリース」「dev 環境」の節は、そちらのリポジトリの決まりである。

```
作業ブランチ  →  develop  (nagiyu-platform とテンプレート。版を持つリポジトリでは、配るものを変えない変更)

作業ブランチ  →  integration/vX.Y.Z  →  develop  →  master  (版を持つリポジトリ)
```

## ブランチの種類

| 種類 | 名前 | デプロイ | 目的 |
|---|---|---|---|
| 作業ブランチ | 自由 | なし | 個別の作業 |
| 統合ブランチ | `integration/vX.Y.Z` | dev 環境、docs の公開サイト | 版の資材を組み立て、dev 環境で検証する。nagiyu-platform とテンプレートには無い |
| develop | `develop` | dev 環境、docs の公開サイト | 完成した資材だけが載る地点 (nagiyu-platform とテンプレートでは、載った時点が正) |
| master | `master` | 本番 | 本番に出ている資材。nagiyu-platform とテンプレートには無い |

docs の公開サイトは 1 つで、`develop` と `integration/**` の push で更新される (`.github/workflows/docs-pages-deploy.yml`)。integration に積んだ文書は、develop に入る前から公開サイトに出る。振る舞いは [docs の検証と公開](../specs/ci/docs.md) にある。

## 作業ブランチ

### 作業ブランチの名前は自由にする

PR のマージで消えるため、名前で追跡する場面がない。どの Issue の作業かは、PR の関連 Issue で追える。

## 統合ブランチ (integration)

### integration は版 (マイルストーン) 単位で切る

名前は `integration/vX.Y.Z` にする。開いている版のマイルストーンに integration が無ければ、`develop` から作る。

対応 (Issue) ごとに切ると、dev 環境が後勝ちのため、dev に資材が出る対応を同時に 1 つしか進められない。develop に次のマイナー版の資材が載ると、パッチ版を develop から出せなくなる。大きい版の資材が先に develop に入ると、小さい版のリリースに混ざって出る。版ごとに切れば、同じ版の対応は 1 つのブランチに積め、大きい版の資材は、小さい版が出るまで develop に入らない。

integration の目的は `CLAUDE.md` の「integration の考え方」を正とする。

### 配るものを変える変更は、dev に出るかによらず、その版の integration に載せる

配るものとは、サービスのイメージ、基盤のスタック、部品のパッケージなど、リリースで出す資材である。ファイルの種類は問わない。デプロイは変更したファイルのパスで決まり、拡張子では決まらないためである。サービスのデプロイ対象に含まれる Markdown は配るものに入る。たとえば nagiyu-portal の技術記事 (`src/content/tech/`) は Markdown だが、アプリのイメージに入るため、その版の integration に載せ、dev 環境の描画を見て検証する。描画は、マージの前に見る。記事専用のブランチ (`integration/{Issue 番号}-{slug}`) から版の integration へ PR を出し、そのブランチを、PR の番号を渡した手動実行で dev 環境に載せる。このブランチは、マージの前に dev 環境へ載せるためだけのもので、版の integration ではない。手順は portal-article スキル (`.claude/skills/portal-article/SKILL.md`) にある。

`CLAUDE.md` や `docs/` の更新、運用ルールの変更のように、配るものを変えないものは、integration を切らずに `develop` へ直接 PR を出してよい。ただし、リリースを中断して起票した、直す Issue ([リリースの規約](./release.md)) の変更は、文書だけでも、中断した版の integration に載せる。直す相手がその版の資材と食い違っており、版と一緒に直して出すためである。

## develop

### develop には完成した資材だけを載せる

integration での検証が済み、完結した単位だけを載せる。develop に載った資材は、そのまま今の状態として読まれるため、未完成のものを載せると、それが今の決まりとして読まれる。master を持つリポジトリでは、載った資材を `master` へ出すためでもある (`CLAUDE.md` の「integration の考え方」)。

### develop に入れたあとで直しが出たら、develop から同じ名前で integration を切り直す

直しは、元の版の integration に載せる。develop に入った時点で integration は消えているため、develop から同じ名前で作り直す。別の名前にすると、同じ版の資材が 2 つのブランチに分かれる。

## リリース

nagiyu-platform とテンプレートには、リリースも master も無い。この節は、master を持つリポジトリ (サービス・基盤・部品) のブランチの扱いである。いつ、何を、どの版で出すかと、リリースの進め方は [リリースの規約](./release.md) にある。この節には、ブランチの扱いだけを置く。

### 版の資材は、integration から develop へ、develop から master へ PR で出す

`release/vX.Y.Z` は使わない。integration で版を上げ、最終確認を終えたら、integration から develop へ PR を出す。develop では反映確認だけを行い、develop から master へ PR を出す。

版を上げる作業を integration の上で行えば、確認した資材と出す資材が同じになる。別のブランチを経由すると、確認したあとに資材が変わりうる。

master には、develop からだけ入れる。master にだけ入った変更が無いため、master と develop の資材はずれない。

`@nagiyu/toolchain` (`packages/toolchain/`) は、nagiyu-platform にあり、master を持たないため、develop に入った時点で npm に出す。理由は [npm パッケージの管理の規約](packages.md) にある。

本番の不具合修正も、急ぎかどうかにかかわらず、パッチ版のリリースとして扱い、「hotfix」という別の手順は設けない。

### リリースのあとは、中身のある integration ごとに develop を取り込む

リリースで develop が進むと、ほかの版の integration は develop から遅れる。遅れた integration ごとに、develop を取り込む Issue を立て、ラベル `claude` を付ける。マイルストーンは取り込み先の版にする ([Issue と PR の分類の規約](./issues-and-prs.md))。取り込みはリリースのたびに必ず行うもので、やるかどうかに人の判断が要らないので、立てた時点で窓口を立てる ([Issue の窓口の規約](./issue-desk.md))。取り込みは PR を通し、dev 環境で確かめる。

中身のある integration とは、develop に無い変更を持つものである。中身の無い integration は、PR や確認を挟まず、develop まで直接進める。取り込んでも dev 環境に載る資材が develop と変わらず、確かめるものが無いためである。

## dev 環境

dev 環境は、リポジトリごとに、そのリポジトリのブランチどうしで共有しており、ロックで排他する。ロックは、dev アカウントの S3 バケット `nagiyu-dev-lock` に置くオブジェクトで、キーは `{リポジトリ名}/{ブランチ名}/pr-{PR 番号}` である。バケットと権限は [dev のロックの置き場](https://github.com/nagiyu/nagiyu-shared-infra/blob/develop/docs/specs/resource/dev-lock.md)、キーの形とワークフローの部品の振る舞いは [nagiyu-workflows の dev のロック](https://github.com/nagiyu/nagiyu-workflows/blob/develop/docs/dev-lock.md) にある。

### ロックの単位はブランチにする

同じブランチの PR は、互いを妨げない。同じブランチのデプロイは、先にマージされた変更を含んで載るため、後勝ちでも先の資材は消えない。排他が要るのは、互いの資材を含まないブランチの間だけである。

### デプロイは、integration か develop への PR のマージと、PR 番号を渡した手動実行で走る

push の先頭コミットをマージコミットに持つ PR を引けなければ、デプロイせずに終わる。失敗にはしない。ロックのキーは PR 番号で持ち主を表すので、PR を経ない push では、ロックを置けず、消す側も決まらないためである。失敗にしないのは、決まりどおりに何もしなかった run を、赤で見せないためである。

push で走るデプロイは、自分の差分ではなく、その push に含まれる変更の全体で決まる。develop を取り込んでから integration へ push すると、取り込んだ変更が `paths` に当たるデプロイも走る。develop と同じコミットで integration を作る push では、変更が無いためデプロイは走らない。

### デプロイの入口で、ほかのブランチのロックがあれば止まる

無ければ、自分のロックを置いてデプロイする。同じブランチのロックは妨げない。判定と書き込みは、ワークフローの `concurrency` で直列にする。並行して入った 2 つのデプロイが、どちらもロックが無いと見て、同時に進むのを避けるためである。

### ロックを置くのはワークフロー、消すのは PR を出した側にする

消すのは、その PR の対応の確認 (反映確認・動作確認) を終えたときである。確認の前に消すと、別のブランチのデプロイが dev 環境を上書きし、確認中の資材が消える。置くのをワークフローにするのは、PR を出した側が置き忘れて、排他が効かなくなるのを避けるためである。

Claude の dev のロールには、このバケットのオブジェクトの削除だけを足す。

### 止まった側は、S3 を見てほかのブランチのロックが無ければ、手動実行で流し直す

通るまで繰り返す。手動実行は、失敗した run の再実行ではなく、ブランチの最新を載せる。再実行では、止まったときのコミットが載る。

### 作り直し・移行と最終確認のロックは、持ち越す

既存の資材を作り直す・移行する変更と、リリースの最終確認のロックは、確認を終えても消さずに持ち越す。作り直し・移行は、確認を終えてから、手動実行の入力で、キーを `pr-{PR 番号}.hold` に付け替える。リリースの最終確認のロックの取り方は、[リリースの規約](./release.md) にある。持ち越すロックは、Issue が閉じていても残骸として扱わない。次のデプロイに dev 環境を渡す時期を、その対応が決めるためである。リリースを中断するときは、最終確認のロックがあれば、持ち越さずに消す ([リリースの規約](./release.md))。

既存の資材を作り直す・移行する Issue は、着手可能タイミングで版の最後に回す。持ち越すロックは develop へのマージまで残り、そのあいだ、ほかのブランチのデプロイを止める。版の最後に回せば、止める期間が短くなる。

### develop へのマージで、マージ元の integration のロックをすべて消す

develop へのマージで走るデプロイは、最初に、マージ元の integration のロックをすべて消す (`.hold` を含む)。版の資材が develop に載れば、integration のロックを持ち越す理由が無くなるためである。

### 確認の前に、`{リポジトリ名}/current` で自分の資材が載っているかを確かめる

デプロイは、いま dev 環境に載っているブランチとコミットを `{リポジトリ名}/current` に書く。反映確認と動作確認の前に、デプロイが成功し、自分の資材が載っていることを確かめる。ロックが排他するのは、載せる側だけである。載った資材が自分のものかは、ロックでは分からない。

### 残ったロックは、進捗会議で拾う

進捗会議の取次役は、`.hold` 以外のロックで、その PR の Issue が閉じているものを、人に聞かずに消す。それ以外は議題にする。Issue が閉じているのに残るロックは、消し忘れだと分かる。そうでないロックは、持ち越しか、確認の途中かを人が決める。

## デプロイと CI

デプロイのトリガーと paths は [ワークフローを書くときの規約](./workflows.md)、デプロイ先は [shared のデプロイ先](https://github.com/nagiyu/nagiyu-shared-infra/blob/develop/docs/specs/deploy.md) にある。PR の検証は、向き先によらず同じものを流す。向き先で分けるのは、未実装の文書の禁止だけで、develop と master 向けの PR で禁止する ([docs の書き方](./docs.md))。
