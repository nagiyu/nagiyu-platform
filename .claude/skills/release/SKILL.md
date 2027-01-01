---
name: release
description: 本番リリース (release → master と develop) を進める。リリースの Issue を受け持ったときに使う。release を切って出すものを確かめる、出すもの全体の差分にレビューを当てる、版を上げる、AWS の資材を点検する、dev 環境に release を載せて最後の確認をする、master と develop への Draft PR を出す、取り込まれたあとに本番と dev 環境を確かめる、直すものが見つかって Issue を戻す、までの手順を持つ。master を持たないリポジトリ (nagiyu-platform とテンプレート) では使わない。
---

# リリース作業

リリースの Issue を受け持ってから、本番を確かめて閉じるまでの手順。決まりは [仕事の進め方](../../../docs/platform/rules/how-we-work.md) の「ブランチ」「リリース」と、[開発の手順の規約](../../../docs/platform/rules/development-flow.md) の「レビュー」「受け入れ」にあり、dev 環境のロックは [ブランチの規約](../../../docs/platform/rules/branching.md) の「dev 環境」にある。**最初にすべてを読む。** このスキルには手順だけを置き、規約と食い違ったら規約に従う。

- 「聞く」と書いたところの聞き方は、[判断軸](../../../docs/platform/rules/decision-criteria.md) にある。
- 版をどこに持つかと、デプロイのワークフローは、そのリポジトリの README で確かめる。
- 本番の不具合の修正も、別の手順を設けず、同じ流れで出す。

## 1. `release` と、出すものを確かめる

前の担当が報告を書いて戻した Issue なら、報告を読み、その続きから進める。

- 前の担当が閉じた PR は、その段に来たら、開き直して使う (`gh api -X PATCH repos/{owner}/{repo}/pulls/<番号> -f state=open`)。`subscribe_pr_activity` でもう一度ウォッチする。`master` 向けの PR なら、見送ったものを、Issue の番号を添えて本文に足す。
- dev 環境での確認の途中だったら、`release` を載せて反映確認をしてから、残りの項目を確かめる。

始めから進めるときは、次の順に確かめる。

1. `release` がまだ無ければ、Issue に書かれたとおりに切る。この Issue のために切ったものではない `release` が残っていれば、消してよいかを聞き、オーナーに消してもらう。
2. Issue に書かれた出すものが、`git log origin/master..origin/release` に入っているかを確かめる。入っていなければ聞く。
3. 書かれていない変更が入っていれば、一覧にして、6 の PR に載せる。オーナーは、それを見て PR を取り込むかを決める。
4. 入っている Issue を、リリースの Issue と、入っている PR の本文から引く。PR は `git log --merges --grep='^Merge pull request' --pretty='%h %s' origin/master..origin/release` で並べる。

本番の DynamoDB の GSI の段階反映のように、一度に出せないものは、リリースを分ける。

## 2. 出すもの全体をレビューする

`git diff origin/master...origin/release` の差分に、[`review`](../review/SKILL.md) スキルのとおりにレビューの担当を当てる。返ってきた指摘は、根拠を確かめて分ける。

- 資料から直し方を決められない指摘は、判断軸で、聞くかどうかを決める。
- `release` の中身に直すものがあれば、下の「直すものが見つかって Issue を戻すとき」へ進む。
- 対応しなかった指摘は、理由と一緒に控えておき、6 の PR に載せる。

## 3. 版を上げる

1. Issue に書かれた版が、中身と合うかを確かめる。合わなければ聞く。本番の資材に効く差分だけを見て、テストや設定だけの変更は除く。目安は次のとおり (パッケージを配るリポジトリは、[判断軸](../../../docs/platform/rules/decision-criteria.md) の「パッケージ」を優先する)。
    - **major**: 利用者から見て互換性のない大きな変化
    - **minor**: 機能追加・画面の刷新・データモデルの再設計。1.0 未満のパッケージでは破壊的変更も minor
    - **patch**: バグ修正、共通ライブラリの版の更新の反映
2. もう上がっていれば、上げ直さない。上がっていなければ、作業ブランチで版を上げ、`release` への Draft PR を出す ([`pr-create`](../pr-create/SKILL.md))。版上げの直しは、作業ブランチで行う。CI の失敗の原因が `release` の中身にあれば、下の「直すものが見つかって Issue を戻すとき」へ進む。
    - `npm version X.Y.Z --no-git-tag-version --workspaces-update=false` をパッケージのディレクトリで実行する。
    - ワークスペースの中のパッケージでは、`npm version` は `package-lock.json` を更新しない。`packages["<パッケージのパス>"].version` を同じ値に書き換える (その行以外は触らない)。

## 4. AWS の資材を点検する

AWS へデプロイするリポジトリで行う。`git diff origin/master...origin/release` のインフラの定義と、デプロイのワークフローを読み、**自動のデプロイだけで済まないもの**を洗い出す。`release` の中身に直すものがあれば、下の「直すものが見つかって Issue を戻すとき」へ進む。オーナーの作業が要るものは聞く。

- `master` への push で、何がどの順にデプロイされるか。1 コマンドで複数のスタックをデプロイしていれば、1 つの失敗で後続も止まる。
- **DynamoDB の GSI を、1 回の更新で 2 つ以上作成していないか**。CloudFormation の更新が失敗する。dev では別々に入っていても、本番で同時に入ると失敗する。前の GSI の作成中 (CREATING / Backfilling) に次を追加しても失敗するので、ACTIVE を待つ。
- **手動で起動するバッチ (一回性の移行など) が無いか**。起動の手順、引数、本番のガード (`confirmEnv` など) を確かめる。非同期の invoke は既定で最大 2 回リトライされるため、冪等でない処理はリトライ 0 回になっているかを見る。Lambda の上限 (15 分) に収まるかを、本番のデータ量で見積もる。
- **Secrets Manager / SSM の名前が変わっていないか**。変えるとリソースが置換され、値が PLACEHOLDER に戻る。

本番の状態は、AWS CLI の読み取り (`describe-table`・`describe-stacks`・`get-function-configuration` など) で確かめる。動いているジョブのように時間で変わるものは、マージの直前に確かめることとして、`master` 向けの PR に書く。

## 5. 最後の確認をする

dev 環境が無いリポジトリでは、dev 環境に載せること、反映確認、ロックは飛ばす。

1. 版上げの PR の番号を渡した手動実行で、`release` を載せる。入力の名前は、そのリポジトリのワークフローに合わせる。

    ```bash
    gh api -X POST repos/{owner}/{repo}/actions/workflows/<デプロイのワークフロー>/dispatches \
      -f ref=release -f 'inputs[environment]=dev' -f 'inputs[mode]=deploy' -f 'inputs[pr-number]=<版上げの PR の番号>'
    ```

2. 反映確認をする。デプロイの成功、`{リポジトリ名}/current` に `release` の最新のコミットが載っていること、各サービスが応答することを確かめる。run が成功で終わっていても、ほかのブランチのロックで止まっていれば、載っていない。そのときの扱いは、仕事の進め方の「ブランチ」と、ブランチの規約の「dev 環境」にある。
3. 出すもの全体の差分から関わる文書を洗い出し、`## 確かめること` の項目を一覧にする (文書、成り立つこと、担保する場所、結果)。
4. 担保する場所ごとに確かめる。どこまで確かめるかは、開発の手順の規約の「受け入れ」にある。
    - テストで担保する項目は、「1. `release` と、出すものを確かめる」で並べた各 PR の CI を見る。先頭のコミットは `gh api repos/{owner}/{repo}/pulls/<番号> --jq .head.sha`、CI は `gh api repos/{owner}/{repo}/commits/<SHA>/check-runs --jq '.check_runs[] | "\(.name) \(.conclusion)"'` で引く。
    - dev 結合環境で担保する項目は、`release` を載せた dev 環境で確かめる。
    - 「担保なし」の項目は、確かめずに、一覧に載せる。
5. 項目が一覧に 1 つも無い Issue は、動作確認を通し、結果を一覧に続けて控える。
6. 直すものが見つかったら、下の「直すものが見つかって Issue を戻すとき」へ進む。確認を終えたら、自分のロックを消す。

## 6. `master` と `develop` へ PR を出す

最後の確認を終えてから、`release` から Draft PR を 1 つずつ出し、そのリポジトリの PR テンプレートを埋め、`subscribe_pr_activity` でウォッチする。先に出さないのは、PR があれば、Draft でも取り込んでよいものと受け取られるためである。

| 向き先 | 題 | 載せるもの |
|---|---|---|
| `master` | `Release vX.Y.Z` | 出す変更の一覧 (Issue に書かれていなかったものは分ける)、版の更新の表 (旧 → 新・種別・理由)、4 の点検の結果、5 の最後の確認の結果、対応しなかった指摘、起票済みで直すものに数えなかったもの (Issue の番号を添える) |
| `develop` | `vX.Y.Z の版を develop に入れる` | `master` 向けの PR への参照 |

CI が落ちたら、流し直しで通るものかを確かめる。`release` の中身に直すものがあれば、下の「直すものが見つかって Issue を戻すとき」へ進む。

## 7. 取り込まれたあとを確かめる

- **`master` に入ったら**、頼まれるのを待たずに本番を確かめる。
    - `master` への push で走ったワークフローが、すべて成功しているか (`gh api 'repos/{owner}/{repo}/actions/runs?branch=master'`)。待ちは `run_in_background` のポーリングで待つ。
    - 変えたリソースが更新されているか (スタックが UPDATE_COMPLETE、ECS の rollout が COMPLETED、Lambda の更新が Successful など)。npm へ publish するリポジトリでは、その版が npmjs.com に出たか。
    - 出した変更の `.hold` が残っていれば消す。
- **`develop` に入ったら**、dev 環境があれば、反映確認をし、自分のロックを消す。
- 両方が済んだら、リリースの Issue を閉じる。`release` は、両方に取り込まれると、GitHub が消す (マージしたブランチの自動の削除の設定)。それでも残っていたら、自分では消さず、閉じるときのコメントで、オーナーに消してもらうよう頼む。

## 直すものが見つかって Issue を戻すとき

何を直すものに数えるかは、開発の手順の規約の「受け入れ」にある。起票済みのものは、6 の `master` 向けの PR に載せるので、番号を控えて進む。

いつ、どう戻すかは、仕事の進め方の「リリース」にある。手順は次のとおり。

1. 直す Issue を立てる。直すもの、その根拠、見つけたリリースの Issue を書く。ラベルは付けない。
2. このリリースで出した PR のうち、開いているものを、版上げの PR も含めて閉じ (`gh api -X PATCH repos/{owner}/{repo}/pulls/<番号> -f state=closed`)、`unsubscribe_pr_activity` でウォッチをやめる。
3. リリースの Issue に報告を書く。仕事の進め方の「担当」で報告に書くと決めたもののほかに、次を書く。
    - 立てた Issue と、出した PR
    - 済んだレビュー、点検、確認の結果
    - `master` 向けの PR に載せるはずだったもの
    - オーナーにしてほしいこと: 直さずに出すなら、リリースの Issue に `ready` を付け直す。直すなら、リリースの Issue を閉じて `release` を消し、直す Issue に `ready` を付ける
4. 自分のロックがあれば片付ける。
5. リリースの Issue から `ready` を外す。

## やらないこと (MUST NOT)

- Draft → Ready の切替、マージ
- `master` / `develop` / `release` への直接 push (`release` を切ることは当たらない)
- `release` を消すこと
- 本番 AWS への書き込み (Lambda の起動、項目の削除など)。要るときは、内容を用意して、オーナーに実行を頼む
