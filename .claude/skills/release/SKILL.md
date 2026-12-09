---
name: release
description: 本番リリース（integration → develop → master）を進める。リリースの Issue に書かれた版と条件の確かめ直し、integration での版の更新と最終確認、AWS 資材の事前点検、develop / master への Draft PR 作成、マージ後の反映確認と本番確認、マイルストーンの更新、リリースノートの案の作成、リリース後の develop の取り込みを行うとき。外へ出したリポジトリ (サービス・基盤・部品) のリリースの Issue を受けた窓口に使う。nagiyu-platform は master を持たず、リリースしない。人の確認の地点以外は止まらずに進め、怪しいときだけ止まる。
---

# リリース作業

版の `integration/vX.Y.Z` で版を上げて最終確認をし、`develop`、`master` の順に出して、本番へデプロイし、リリースノートの案を渡すまでの手順。決まり (出してよい条件、版の決め方、止まるとき) は [リリースの規約](../../../docs/platform/rules/release.md) にあり、ブランチの扱いと dev 環境のロックは [ブランチの規約](../../../docs/platform/rules/branching.md) の「リリース」「dev 環境」にある。**最初に両方を読む。** このスキルには手順だけを置き、規約と食い違ったら規約に従う。

外へ出したリポジトリのリリースにだけ使う。nagiyu-platform は master を持たず、develop に入った時点が正になるので、リリースしない。リポジトリごとに違う点 (版をどこに持つか、デプロイのワークフロー) は、そのリポジトリの README の「ブランチとリリース」に従う。

## 鉄則

- 人の確認 (develop 向けの PR を出す前) 以外では、ステップごとに人の指示を待たない。マージのあとも、反映確認、本番の確認、マイルストーンの更新、リリースノートの案まで続ける。
- 規約の「人の確認の地点以外は止まらずに進め、怪しいときだけ止まる」に当たったら、PR を出さずに止まり、確認を頼む。窓口なら「【判断待ち】」を書く ([Issue の窓口の規約](../../../docs/platform/rules/issue-desk.md))。
- PR は Draft で作成する。Ready 化・マージは人手。
- 本番 AWS は読み取り専用で確認する（Claude の AWS 権限は read-only）。書き込み操作（Lambda 起動・アイテム削除など）は、Claude が内容を用意して**人が実行**する。
- 出力は日本語。

## 1. 条件の確かめ直し

条件の確かめ方は [`release-check`](../release-check/SKILL.md) の「1. 条件を確かめる」にある。リリースの Issue を受けた側は、立てた時点から状況が変わっていないかを、ここで確かめ直すだけにする。

- リリースの Issue に書かれた版が、`release-check` で選ばれる版 (完了したマイルストーンのうち、版がいちばん小さいもの) と一致するか。
- 条件がまだ満たされているか (立てたあとに、マイルストーンの無い Issue や、小さい版の開いた Issue が増えていないか)。
- 満たさなければ、止まって確認を頼む。

## 2. 出す中身の確認

- `integration/vX.Y.Z` が無ければ、中身が無い版である。`develop` から作って進める。
- `origin/develop..origin/integration/vX.Y.Z` の差分から、出す変更を、マイルストーンの Issue と、マイルストーンに入っていなかった変更に分けて一覧にする (PR の本文に使う)。
- integration に、まだ出せない資材が載っていないかを確かめる (確認中の対応、段階的な反映で戻す前のものなど)。載っていれば止まる。段階的に反映するものは、手順 4 のとおり版を分けて出す。

## 3. 版の更新

版は、マイルストーンの名前 `vX.Y.Z` で決まっている。差分を読み、版と中身が合うかを確かめる。合わなければ止まる (壊れる変更が入っているのにパッチ、機能追加が入っているのにパッチ、など)。

- **本番資材に効く差分だけを見る**。`tests/`・`e2e/`・`playwright.config`・`.env.test`・`eslint.config` などテスト・設定だけの変更は除外する。
- 判断の目安 (パッケージを配るリポジトリは、[外へ出したリポジトリの判断軸](../../../docs/platform/rules/decision-criteria.md) の「パッケージ」を優先する):
    - **major**: 利用者から見て互換性のない大きな変化
    - **minor**: 機能追加・画面の刷新・データモデルの再設計。1.0 未満のパッケージでは破壊的変更も minor
    - **patch**: バグ修正、共通ライブラリの版の更新の反映
- 版を持つ場所は、README の「ブランチとリリース」に従って更新する。複数のパッケージを持つリポジトリで、どれを上げてどれを据え置くかは、自分で決めて、理由を PR に書く。迷ったものは PR の「レビューポイント」に分けて書く。
- 版の更新は、作業ブランチを切って、`integration/vX.Y.Z` への PR で入れる (`integration` への直接 push はしない。デプロイは PR のマージで走るため)。
- `npm version X.Y.Z --no-git-tag-version --workspaces-update=false` をパッケージのディレクトリで実行する。ワークスペースの中のパッケージでは、`npm version` は `package-lock.json` を更新しないので、`package-lock.json` の `packages["<パッケージのパス>"].version` を同じ値に書き換える（その行以外は触らない）。
- コミットメッセージ例:

    ```
    リリース準備: vX.Y.Z の版を更新

    - @nagiyu/xxx-web: 1.4.0 → 1.5.0 (minor)
    ```

Issue タイトルとコミットメッセージ（`git log --no-merges`）を根拠として PR に添える。

## 4. develop へ出す前の AWS 資材点検

AWS へデプロイするリポジトリで行う。インフラの定義と、デプロイのワークフローの差分を読み、**自動デプロイだけでは済まないもの**を洗い出す。見つかったら止まる。差分は `origin/master..origin/integration/vX.Y.Z` で見る。

- 各デプロイワークフローが master への push で何をどの順にデプロイするかを確認する（例: 1 コマンドで複数スタックを deploy していれば、1 つの失敗で後続も止まる）。
- 過去に問題になった観点:
    - **DynamoDB の GSI を 1 回の更新で 2 つ以上作成しない**。CloudFormation の更新が失敗する。dev では別々に入っていても、本番で同時に入ると失敗する。段階的に反映する（版を分けて、片方を先の版で、残りを次の版で入れる等）。GSI の作成中（CREATING / Backfilling）に次の GSI を追加しても失敗するので、ACTIVE を待つ。
    - **手動発火のバッチ（一回性の移行など）**。起動手順・引数・本番ガード（`confirmEnv` 等）を事前に確認する。**非同期 invoke は既定で最大 2 回リトライされる**ため、冪等でない処理はリトライ 0 回になっているかを見る。実行時間が Lambda の上限（15 分）に収まるかも本番データ量で見積もる。
    - **Secrets Manager / SSM の名前変更**。名前を変えるとリソースが置換され、値が PLACEHOLDER に戻る。
- 本番の現状は AWS CLI（read-only）で確認できる（`describe-table`・`describe-stacks`・`get-function-configuration` 等）。
- 時間で変わる本番の状態 (動いているジョブなど) は、点検の時点の結果が、マージのときには変わっている。マージの直前に確かめることとして、master 向けの PR に書く。

## 5. 最終確認

版の各 Issue の確認 (反映確認・動作確認) を、`integration/vX.Y.Z` の上で 1 回ずつ通す。develop に載った資材はそのまま今の状態として読まれるので、出す前に確かめ終える。

- 版の更新の PR がマージされ、デプロイが走ったら、デプロイの成功と、`{リポジトリ名}/current` に integration の最新のコミットが載っていることを確かめてから、確認を始める。ほかのブランチのロックで止まったら、ロックが消えるのを見て、手動実行で流し直す ([ブランチの規約](../../../docs/platform/rules/branching.md) の「dev 環境」)。
- 確認の対象は、版の Issue ごとの反映確認と、dev の環境に依存する動作確認。環境に依存しないものは、手元で確かめる。
- 最終確認のロックは、消さずに `.hold` に付け替えて持ち越す (手動実行の入力で、キーを `pr-{PR 番号}.hold` に付け替える)。develop へのマージで走るデプロイが、マージ元の integration のロックをすべて消す。
- 確認で問題が出たら、integration の上で直し、版の Issue に戻して扱う。直して再び確認を通すまで、先へ進まない。

## 6. develop 向けの PR

最終確認を終えたら、**PR を作る前に、必ず人へ確認を取る**。PR が存在すれば、Draft であっても、人はマージしてよいものと受け取るためである。承認を得てから、`integration/vX.Y.Z` から `develop` へ Draft PR を作成し、`subscribe_pr_activity` でウォッチする。

- タイトル `Release vX.Y.Z を develop へ出す`。出す変更の一覧 (マイルストーンの Issue と、マイルストーンに入っていなかった変更を分ける)、版の更新の表（旧 → 新・種別・主な理由）、据え置いたパッケージとその理由、手順 4 の点検の結果、最終確認の結果を記載する。
- そのリポジトリの PR テンプレートに従う。
- 人がマージしたら、develop のデプロイが成功し、`current` に develop が載っていて、各サービスが応答することを確かめる (反映確認だけ。動作確認は integration で済んでいる)。マージ元の integration のロックは、このデプロイが消す。

## 7. master 向けの PR

反映確認を終えたら、`develop` から `master` へ Draft PR を作成し、`subscribe_pr_activity` でウォッチする。

- タイトル `Release vX.Y.Z`。出す変更の一覧、版の更新の表（旧 → 新・種別・主な理由）、据え置いたパッケージとその理由、手順 4 の点検の結果、マージ後の手作業を記載する。
- そのリポジトリの PR テンプレートに従う。
- master と develop は develop → master の一方向だけなので、develop 向けの戻しの PR は要らない。

## 8. マージ後の本番確認

master 向けの PR がマージされたら、頼まれるのを待たずに確かめる。

- master への push で走ったデプロイワークフローがすべて success か確認する（`gh api repos/{owner}/{repo}/actions/runs?branch=master`）。npm へ publish するリポジトリでは、その版が npmjs.com に出たかを確かめる。
- 変更したリソースを AWS CLI で確認する（スタックが UPDATE_COMPLETE、ECS の rollout が COMPLETED、Lambda の更新が Successful など）。
- 待ちが発生する場合は `run_in_background` のポーリングで待つ。定期チェック（`send_later`）は人に頼まれた場合のみ使う。

## 9. マイルストーンの更新

master 向けの PR がマージされたら、規約の「リリースのあとに、マイルストーンを新しい並びに更新する」に沿って、マイルストーンを新しい今の版の並びに合わせる。本番の確認を待たずに行ってよい。

- 出した版を閉じる: `gh api -X PATCH repos/{owner}/{repo}/milestones/{number} -f state=closed`
- 出した版より小さい、開いているものを消す: `gh api -X DELETE repos/{owner}/{repo}/milestones/{number}`。消す前に、Issue が付いていないことを `milestone:vX.Y.Z is:issue` の検索で確かめる。付いていれば消さずに残し、人に知らせる (窓口なら、リリースの Issue にコメントで書く)。
- 足りないものを作る: `gh api repos/{owner}/{repo}/milestones -f title=vX.Y.Z`
- した操作 (閉じた・消した・作った版) を、リリースノートの案と一緒に人に渡す。

## 10. リリースノートの案の作成

本番確認が終わったら、GitHub Release に載せる本文の案を作って人に渡す。窓口なら、リリースの Issue にコメントで書く。タグと Release は人が作る。

- 直前のリリースの本文を読み、見出しの構成と粒度をそろえる (`gh api repos/{owner}/{repo}/releases/latest` 等)。直前のリリースが無ければ、下の構成で書く。
- 材料は、マイルストーンの Issue (タイトルと本文)、マイルストーンに入っていなかった変更、master 向け PR の説明、手順 4 の点検の結果。
- 構成は次のとおり。当てはまる項目が無い見出しは省く。
    - `## 主な変化` の下に、利用者から見た変化 / 不具合修正 / 開発の運用 / 本番の資材の変化
    - 末尾に `<details>` で対応した Issue の一覧。summary に件数を書き、番号順に並べる
- 書き方は次のとおり。
    - 利用者や運用者から見て何が変わったかを文で書く。Issue タイトルの書き写しにしない。
    - 各項目の末尾に Issue 番号を添える。
    - 本番の資材の変化には、AWS リソースの変化、マージ後の手作業、本番に効く依存の更新を書く。AWS リソースが変わらないときも、そう書く。
    - 見送ってクローズした Issue も、Issue の一覧に含める。

## 11. リリース後の develop の取り込み

リリースで develop が進んだら、ほかの版の integration は develop から遅れる。`integration/**` を列挙し、integration ごとに、develop との差分を見る。決まりは [ブランチの規約](../../../docs/platform/rules/branching.md) の「リリースのあとは、中身のある integration ごとに develop を取り込む」にある。

- **中身のある integration** (develop に無い変更を持つもの): develop を取り込む Issue を立てる。マイルストーンは取り込み先の版にする。着手可能タイミングは「すぐ」と書く。ラベル `claude` は付けない。窓口が自分のリポジトリの Issue に付けてよいのは、リリースの Issue だけである ([Issue の窓口の規約](../../../docs/platform/rules/issue-desk.md))。版のマイルストーンと着手可能タイミングがあるので、進捗会議が窓口を立てる。取り込みは PR を通し、dev で確かめる。
- **中身の無い integration**: develop を取り込んで push し、develop まで直接進める。PR も確認も挟まない。取り込んでも dev に載る資材が develop と変わらないためである。
- 見分け方は、`git diff origin/develop...origin/integration/vX.Y.Z` に、配るもの (`src` や配る設定など) の変更が含まれるかで決める。

## 注意点

- **版を分けて出す**。本番の GSI の段階反映のように、一度に出せないものは、版を分ける。1 つ目の版で片方を入れて、次の版で残りを入れる。次の版の資材は、その版の integration に載せ、先の版が出てから進める。
- 本番の不具合修正も「hotfix」という別手順は設けず、パッチ版のリリースとして扱う。小さい版の integration (無ければ `develop` から作る) で直し、dev で確認してから、このスキルで出す (本番で直接試さない)。
- develop に入れたあとで直しが出たら、develop から同じ名前で integration を切り直し、その上で直す ([ブランチの規約](../../../docs/platform/rules/branching.md))。

## やらないこと（MUST NOT）

- Draft → Ready の切替、マージ
- `master` / `develop` / `integration/**` への直接 push (手順 11 の、中身の無い integration を develop まで進める push を除く)
- 人の確認を取る前の、develop 向けの PR の作成
- Issue・PR へのラベル・マイルストーンの付与・変更 (マイルストーンそのものの作成・クローズ・削除は手順 9 で行う。例外は、リリースの Issue と取り込みの Issue に付ける `claude` と、取り込みの Issue のマイルストーン)
- 本番 AWS への書き込み操作
- タグと GitHub Release の作成

## 関連

- [`docs/platform/rules/release.md`](../../../docs/platform/rules/release.md)
- [`docs/platform/rules/branching.md`](../../../docs/platform/rules/branching.md)
- [`release-check`](../release-check/SKILL.md)
