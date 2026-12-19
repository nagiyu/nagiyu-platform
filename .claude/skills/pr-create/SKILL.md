---
name: pr-create
description: Draft PR を作成する。作業ブランチから、版の integration (integration/vX.Y.Z) または develop へ PR を出すとき、PR テンプレートを埋めて Draft で作成し CI をウォッチするとき。Ready 化・マージ・クローズは人手のため行わない。
---

# PR 作成フロー

対応する側が、成果物のレビューで直すものが無くなったあと、Draft PR を作成する手順 (そこまでの手順は [`issue-flow`](../issue-flow/SKILL.md))。**PR 作成は担当 (サブエージェント) にさせない**。

## 鉄則

- **必ず Draft で作成する**。Draft → Ready の切替・マージ・クローズは**人手**（Claude は行わない）。
- レビュー対応で追加 push しても **Draft 状態を維持**する。
- `.github/pull_request_template.md` の構造をすべて埋める（変更概要・関連 Issue・変更種別・実装チェックリスト・テスト内容・レビューポイント・対応しなかったレビューの指摘・UI 変更時はスクリーンショット）。
- 「対応しなかったレビューの指摘」には、レビューの担当が出して、直さなかった指摘を、理由と一緒にすべて載せる。根拠の無い指摘も、根拠を読んで誤りと判断した指摘も載せる。無ければ「なし」と書く。
- 出力（PR タイトル・本文・コメント）は日本語。
- タイトルは「何を変えるか」を文で書き、種別プレフィックスは付けない。

## ターゲットブランチの選び方

決まりと理由は [ブランチの規約](../../../docs/platform/rules/branching.md) の「統合ブランチ (integration)」にある。

| 変更の性質 | ターゲット |
|---|---|
| 版を持つリポジトリで、配るものを変える変更 (dev に出るかによらない) | Issue のマイルストーンの版の `integration/vX.Y.Z` (無ければ `develop` から作る) |
| 配るものを変えない変更 (docs、`CLAUDE.md`、`.claude/skills`、運用ルールなど) | `develop` |
| nagiyu-platform とテンプレート | `develop` (版も integration も持たない) |

- Issue に版のマイルストーンが付いていれば、変更が文書だけでも、その版の `integration/vX.Y.Z` へ出す (リリースを中断して起票した、直す Issue が当たる。[Issue と PR の分類の規約](../../../docs/platform/rules/issues-and-prs.md))。
- 配るものを変える変更で、Issue に版のマイルストーンが無い (無い、または `Backlogs`) ときは、版を選ばず、PR を出さない。人に版を求める (窓口なら「【判断待ち】」。[Issue の窓口の規約](../../../docs/platform/rules/issue-desk.md))。マイルストーンを付けるのは人である。
- 前の PR の上に積む PR は、前の PR のブランチをターゲットにする。

## 関連 Issue とクローズ

- `Closes #` 等の closing keyword は**書かない**。関連 Issue は `#番号` で参照するだけにする。
- Issue は完了した時点で、開いていれば Claude が手動でクローズする。
    - 親（メイン）Issue: 版を持つリポジトリでは、版の integration へ取り込まれ、integration の上で確認を終えた時点。develop への取り込みは待たない。develop へ直接出す変更は、develop に載り、確認を終えた時点。
    - サブ Issue: integration に取り込まれ、確認を終えてから。進捗の可視化が目的。
    - 反映確認は全件必須。動作確認は手元が基本で、dev の環境に依存するものだけ dev で確かめる。dev に資材が出ない変更は畳んでよい。詳細は CLAUDE.md「人ゲートと PR」。
- dev に出る PR は、マージのあと、確認の前に、デプロイの成功と、`{リポジトリ名}/current` に自分のブランチとコミットが載っていることを確かめる。ほかのブランチのロックで止まったら、ロックが消えるのを見て手動実行で流し直す ([ブランチの規約](../../../docs/platform/rules/branching.md) の「dev 環境」)。
- 確認を終えたら、自分の PR のロックを消す。作り直し・移行の対応は、消さずに `.hold` に付け替えて持ち越す。
- integration → develop の PR は、リリースの流れの中で、最終確認を終えてから出す ([`release`](../release/SKILL.md))。ここでは作らない。

## 作成後

- 作成した PR の CI をウォッチし、失敗は autofix する（`subscribe_pr_activity`）。
- 方針 1 つごとに**小さい Draft PR**とし、大粒度レビューを避ける。
    - 目安は差分 1000 行程度（追加 + 削除。画像などのバイナリと、`package-lock.json` などの自動生成ファイルは数えない）。
    - 分割はビルド・動作が壊れない単位で行う。壊さずに分割するのが難しい場合は超えてよい。

## やらないこと（MUST NOT）

- Draft → Ready の切替、マージ、クローズ（明示指示がある場合を除く）
- ラベル・マイルストーン・Assignee の付与
- integration → develop の PR を、リリースの流れの外で作成する

## 関連

- [`.github/pull_request_template.md`](../../../.github/pull_request_template.md)
- [`docs/platform/rules/branching.md`](../../../docs/platform/rules/branching.md)
- [`release`](../release/SKILL.md)
