---
name: release
description: 本番リリース（develop → master）を進める。マイルストーンの完了確認、release/vX.Y.Z ブランチの作成、版の更新、AWS 資材の事前点検、master / develop への Draft PR 作成、マージ後の本番デプロイ確認、マイルストーンの更新、リリースノートの案の作成を行うとき。nagiyu-platform のリリースにも、外へ出したリポジトリのリリースの Issue を受けた窓口にも使う。Draft PR まで止まらずに進め、怪しいときだけ止まる。
---

# リリース作業

`develop` を `master` へ取り込み、本番へデプロイし、リリースノートの案を渡すまでの手順。決まり (出してよい条件、版の決め方、止まるとき) は [リリースの規約](../../../docs/platform/rules/release.md) にあり、ブランチの扱いは [ブランチの規約](../../../docs/platform/rules/branching.md) の「リリース」にある。**最初に両方を読む。** このスキルには手順だけを置き、規約と食い違ったら規約に従う。

nagiyu-platform のリリースにも、外へ出したリポジトリのリリースにも使う。リポジトリごとに違う点 (版をどこに持つか、デプロイのワークフロー) は、そのリポジトリの README の「ブランチとリリース」に従う。このスキルの「nagiyu-platform では」と書いた箇所は、nagiyu-platform のときだけ当てはまる。

## 鉄則

- master 向けと develop 向けの Draft PR を出すまで、ステップごとに人の指示を待たない。マージのあとも、本番の確認、マイルストーンの更新、リリースノートの案まで続ける。
- 規約の「怪しいときだけ止まる」に当たったら、PR を出さずに止まり、確認を頼む。窓口なら「【判断待ち】」を書く ([Issue の窓口の規約](../../../docs/platform/rules/issue-desk.md))。
- PR は Draft で作成する。Ready 化・マージは人手。
- 本番 AWS は読み取り専用で確認する（Claude の AWS 権限は read-only）。書き込み操作（Lambda 起動・アイテム削除など）は、Claude が内容を用意して**人が実行**する。
- 出力は日本語。

## 1. マイルストーンの完了確認

規約の「リリースしてよいか」の条件を、上から順に確かめる。マイルストーンを置くリポジトリ (版を持つ、外へ出したリポジトリ) で行う。

- マイルストーンの無い、開いている Issue を `gh api -X GET search/issues -f q='repo:{owner}/{repo} is:issue is:open no:milestone'` で探す。リリースを進める Issue そのもののほかに 1 件でもあれば、止まって確認を頼む。
- 開いているマイルストーンを `gh api repos/{owner}/{repo}/milestones?state=open` で取り、版の形の名前のものを、版の番号の順に並べる。
- 各マイルストーンの Issue を `milestone:vX.Y.Z is:issue` の検索で数え、完了しているもの (1 件以上あり、すべてクローズ済み) のうち、版がいちばん小さいものを選ぶ。リリースの Issue に版が書かれていれば、それと一致するかを確かめる。
    - マイルストーンの `open_issues` と `closed_issues` は **PR も数える**。Issue 検索の件数と合わないときは `milestone:vX.Y.Z is:pr` の検索で差分を説明する。
- 選んだ版より小さい版のマイルストーンに、開いた Issue が無いことを確かめる。空のものは止める理由にしない。
- master の版が、その版より前であることを確かめる。
- 条件を満たさなければ、止まって確認を頼む。

## 2. 出す中身の確認とリリースブランチの作成

- `origin/master..origin/develop` の差分から、出す変更を、マイルストーンの Issue と、マイルストーンに入っていなかった変更に分けて一覧にする (PR の本文に使う)。
- develop に、まだ本番に出せない資材が載っていないかを確かめる (dev で確認中の対応、段階的な反映で戻す前のものなど)。載っていれば止まる。
- `develop` から `release/vX.Y.Z` を作成する。master から作るのは、止まって確認を頼み、そう決まったときだけ。

## 3. 版の更新

版は、マイルストーンの名前 `vX.Y.Z` で決まっている。差分を読み、版と中身が合うかを確かめる。合わなければ止まる (壊れる変更が入っているのにパッチ、機能追加が入っているのにパッチ、など)。

- **本番資材に効く差分だけを見る**。`tests/`・`e2e/`・`playwright.config`・`.env.test`・`eslint.config` などテスト・設定だけの変更は除外する。
- 判断の目安 (パッケージを配るリポジトリは、[外へ出したリポジトリの判断軸](../../../docs/platform/rules/decision-criteria.md) の「パッケージ」を優先する):
    - **major**: 利用者から見て互換性のない大きな変化
    - **minor**: 機能追加・画面の刷新・データモデルの再設計。1.0 未満のパッケージでは破壊的変更も minor
    - **patch**: バグ修正、共通ライブラリの版の更新の反映
- 版を持つ場所は、README の「ブランチとリリース」に従って更新する。複数のパッケージを持つリポジトリで、どれを上げてどれを据え置くかは、自分で決めて、理由を PR に書く。迷ったものは PR の「レビューポイント」に分けて書く。
- `npm version X.Y.Z --no-git-tag-version --workspaces-update=false` をパッケージのディレクトリで実行する。ワークスペースの中のパッケージでは、`npm version` は `package-lock.json` を更新しないので、`package-lock.json` の `packages["<パッケージのパス>"].version` を同じ値に書き換える（その行以外は触らない）。
- コミットメッセージ例:

    ```
    リリース準備: vX.Y.Z の版を更新

    - @nagiyu/xxx-web: 1.4.0 → 1.5.0 (minor)
    ```

### nagiyu-platform では

- リリースの版 `vX.Y.Z` はマイルストーンの名前で、各パッケージの版とは別に持つ。
- **上げるのは Web パッケージのみ**（慣例）。core / batch / infra は据え置く。上げ幅は上の目安でパッケージごとに決め、リファクタ・テスト・設定のみで本番の挙動が変わらないものは据え置く。
    - 共通ライブラリ（`@nagiyu/ui` 等）は各リポジトリで修正され、このリポジトリには npm の版を上げる変更として入る。版を上げた依存を使う Web パッケージを、`package.json` と `package-lock.json` の差分と利用箇所の grep で確認し、patch にする。
- Issue タイトルとコミットメッセージ（`git log --no-merges`）を根拠として PR に添える。

## 4. master 取り込み前の AWS 資材点検

AWS へデプロイするリポジトリで行う。インフラの定義 (nagiyu-platform では `infra/**`) と、デプロイのワークフローの差分を読み、**自動デプロイだけでは済まないもの**を洗い出す。見つかったら止まる。

- 各デプロイワークフローが master への push で何をどの順にデプロイするかを確認する（例: 1 コマンドで複数スタックを deploy していれば、1 つの失敗で後続も止まる）。
- 過去に問題になった観点:
    - **DynamoDB の GSI を 1 回の更新で 2 つ以上作成しない**。CloudFormation の更新が失敗する。dev では別々に入っていても、本番で同時に入ると失敗する。段階的に反映する（片方を外してリリースし、次のリリースで戻す等）。GSI の作成中（CREATING / Backfilling）に次の GSI を追加しても失敗するので、ACTIVE を待つ。
    - **手動発火のバッチ（一回性の移行など）**。起動手順・引数・本番ガード（`confirmEnv` 等）を事前に確認する。**非同期 invoke は既定で最大 2 回リトライされる**ため、冪等でない処理はリトライ 0 回になっているかを見る。実行時間が Lambda の上限（15 分）に収まるかも本番データ量で見積もる。
    - **Secrets Manager / SSM の名前変更**。名前を変えるとリソースが置換され、値が PLACEHOLDER に戻る。
- 本番の現状は AWS CLI（read-only）で確認できる（`describe-table`・`describe-stacks`・`get-function-configuration` 等）。
- 時間で変わる本番の状態 (動いているジョブなど) は、点検の時点の結果が、マージのときには変わっている。マージの直前に確かめることとして、master 向けの PR に書く。

## 5. PR の作成

`release/vX.Y.Z` から 2 本の Draft PR を作成し、両方を `subscribe_pr_activity` でウォッチする。

- **master 向け**: タイトル `Release vX.Y.Z`。出す変更の一覧 (マイルストーンの Issue と、マイルストーンに入っていなかった変更を分ける)、版の更新の表（旧 → 新・種別・主な理由と Issue 番号）、据え置いたパッケージとその理由、手順 4 の点検の結果、マージ後の手作業を記載する。
- **develop 向け**: タイトル `Release vX.Y.Z を develop へ反映`。版の更新を develop に戻す。
- `.github/pull_request_template.md` の構造に従う（→ `pr-create` スキル）。外へ出したリポジトリでは、そのリポジトリの PR テンプレートに従う。

## 6. マージ後の本番確認

master 向けの PR がマージされたら、頼まれるのを待たずに確かめる。

- master への push で走ったデプロイワークフローがすべて success か確認する（`gh api repos/{owner}/{repo}/actions/runs?branch=master`）。npm へ publish するリポジトリでは、その版が npmjs.com に出たかを確かめる。
- 変更したリソースを AWS CLI で確認する（スタックが UPDATE_COMPLETE、ECS の rollout が COMPLETED、Lambda の更新が Successful など）。
- 待ちが発生する場合は `run_in_background` のポーリングで待つ。定期チェック（`send_later`）は人に頼まれた場合のみ使う。

## 7. マイルストーンの更新

master 向けの PR がマージされたら、規約の「リリースのあとに、マイルストーンを新しい並びに更新する」に沿って、マイルストーンを新しい今の版の並びに合わせる。本番の確認を待たずに行ってよい。マイルストーンを置くリポジトリ (版を持つ、外へ出したリポジトリ) で行う。

- 出した版を閉じる: `gh api -X PATCH repos/{owner}/{repo}/milestones/{number} -f state=closed`
- 出した版より小さい、開いているものを消す: `gh api -X DELETE repos/{owner}/{repo}/milestones/{number}`。消す前に、Issue が付いていないことを `milestone:vX.Y.Z is:issue` の検索で確かめる。付いていれば消さずに残し、人に知らせる (窓口なら、リリースの Issue にコメントで書く)。
- 足りないものを作る: `gh api repos/{owner}/{repo}/milestones -f title=vX.Y.Z`
- した操作 (閉じた・消した・作った版) を、リリースノートの案と一緒に人に渡す。

## 8. リリースノートの案の作成

本番確認が終わったら、GitHub Release に載せる本文の案を作って人に渡す。窓口なら、リリースの Issue にコメントで書く。タグと Release は人が作る。

- 直前のリリースの本文を読み、見出しの構成と粒度をそろえる (`gh api repos/{owner}/{repo}/releases/latest` 等)。直前のリリースが無ければ、下の構成で書く。
- 材料は、マイルストーンの Issue (タイトルと本文)、マイルストーンに入っていなかった変更、master 向け PR の説明、手順 4 の点検の結果。
- 構成は次のとおり。当てはまる項目が無い見出しは省く。
    - `## 主な変化` の下に、利用者から見た変化 / 不具合修正 / 開発の運用 / 本番の資材の変化。nagiyu-platform では、全サービス共通 / サービスごとの不具合修正 / プラットフォームの共通化 / 開発の運用 / 本番の資材の変化
    - 末尾に `<details>` で対応した Issue の一覧。summary に件数を書き、番号順に並べる
- 書き方は次のとおり。
    - 利用者や運用者から見て何が変わったかを文で書く。Issue タイトルの書き写しにしない。
    - 各項目の末尾に Issue 番号を添える。
    - nagiyu-platform では、サービスごとの項目は、サービス名を太字にして 1 サービス 1 行にまとめる。
    - 本番の資材の変化には、AWS リソースの変化、マージ後の手作業、本番に効く依存の更新を書く。AWS リソースが変わらないときも、そう書く。
    - 見送ってクローズした Issue も、Issue の一覧に含める。

## 注意点

- **master と develop の資材をずらしたままにしない**。master に入れた変更は develop にも入れる（→ [`docs/platform/rules/branching.md`](../../../docs/platform/rules/branching.md) の「master と develop の資材をずらしたままにしない」）。
    - 本番の GSI 段階反映のように一時的に外す場合は、外したら戻すまでを 1 組として扱い、戻すリリースまで見届ける。
    - develop 向け PR をマージした後で release ブランチに追加コミットした場合は、develop にも反映されているかを確認する。
- 本番の不具合修正も「hotfix」という別手順は設けず、リリースとして扱う（起点は上の「2. 出す中身の確認とリリースブランチの作成」）。
- 本番で問題が出た場合は、修正を develop に入れて dev で確認してから、パッチリリース（vX.Y.Z+1）で本番に入れる（本番で直接試さない）。

## やらないこと（MUST NOT）

- Draft → Ready の切替、マージ
- `master` / `develop` への直接 push
- Issue・PR へのラベル・マイルストーンの付与・変更 (マイルストーンそのものの作成・クローズ・削除は手順 7 で行う)
- 本番 AWS への書き込み操作
- タグと GitHub Release の作成

## 関連

- [`docs/platform/rules/release.md`](../../../docs/platform/rules/release.md)
- [`docs/platform/rules/branching.md`](../../../docs/platform/rules/branching.md)
- [`.claude/skills/pr-create/SKILL.md`](../pr-create/SKILL.md)
- [`.github/pull_request_template.md`](../../../.github/pull_request_template.md)
