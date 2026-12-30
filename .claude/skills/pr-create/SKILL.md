---
name: pr-create
description: Draft PR を作成する。作業ブランチから develop へ PR を出すとき、名前付きの integration や、リリースの版上げで release へ出すとき、PR テンプレートを埋めて Draft で作成し CI をウォッチするとき。Ready 化・マージ・クローズは人手のため行わない。
---

# PR 作成フロー

対応する側が、成果物のレビューで直すものが無くなったあと、Draft PR を作成する手順 (そこまでの手順は [`issue-flow`](../issue-flow/SKILL.md))。**PR 作成は、作る担当とレビューの担当 (サブエージェント) にさせない**。

## 鉄則

- **必ず Draft で作成する**。Draft → Ready の切替・マージ・クローズは**人手**（Claude は行わない）。
- レビュー対応で追加 push しても **Draft 状態を維持**する。
- `.github/pull_request_template.md` の構造をすべて埋める（変更概要・関連 Issue・変更種別・実装チェックリスト・テスト内容・レビューポイント・対応しなかったレビューの指摘・UI 変更時はスクリーンショット）。
- 「対応しなかったレビューの指摘」には、レビューの担当が出して、直さなかった指摘を、理由と一緒にすべて載せる。根拠の無い指摘も、根拠を読んで誤りと判断した指摘も載せる。無ければ「なし」と書く。
- [判断軸](../../../docs/platform/rules/decision-criteria.md) が PR の本文に書くと決めているもの (選んだ方式と理由、覆す決まりなど) は、「レビューポイント」に書く。
- 出力（PR タイトル・本文・コメント）は日本語。
- タイトルは「何を変えるか」を文で書き、種別プレフィックスは付けない。

## ターゲットブランチの選び方

ブランチの意味と使い分けは [仕事の進め方](../../../docs/platform/rules/how-we-work.md) の「ブランチ」にある。

| 変更 | ターゲット |
|---|---|
| 普段の変更 | `develop` |
| 溜める先の名前付きの `integration` が、Issue に書かれている変更 | その `integration` |
| 溜めた `integration` が出せるようになったとき | `develop` |
| リリースの版上げ | `release` |
| 前の PR の上に積む PR | 前の PR のブランチ |

- `master` を持つリポジトリで版を上げるのは、リリースの Issue の PR だけにする。ほかの PR で上げると、リリースを通らずに版が動くためである。
- `release` から出す PR は、[`release`](../release/SKILL.md) スキルで出す。

## 関連 Issue とクローズ

- `Closes #` 等の closing keyword は**書かない**。関連 Issue は `#番号` で参照するだけにする。
- Issue を閉じる時点は [仕事の進め方](../../../docs/platform/rules/how-we-work.md) の「担当」に、確認のしかたは [Claude の担当の手順](../../../docs/platform/rules/claude-assignee.md) の「確認」に、ロックの扱いは [ブランチの規約](../../../docs/platform/rules/branching.md) の「dev 環境」にある。

## 作成後

- 作成した PR の CI をウォッチし、失敗は autofix する (`subscribe_pr_activity`)。
- 方針 1 つごとに**小さい Draft PR**とし、大粒度レビューを避ける。
    - 目安は差分 1000 行程度（追加 + 削除。画像などのバイナリと、`package-lock.json` などの自動生成ファイルは数えない）。
    - 分割はビルド・動作が壊れない単位で行う。壊さずに分割するのが難しい場合は超えてよい。

## やらないこと（MUST NOT）

- Draft → Ready の切替、マージ、クローズ (明示の指示があるときと、リリースを止めるときを除く)
- ラベル・Assignee の付与

## 関連

- [`.github/pull_request_template.md`](../../../.github/pull_request_template.md)
- [`docs/platform/rules/how-we-work.md`](../../../docs/platform/rules/how-we-work.md)
- [`docs/platform/rules/branching.md`](../../../docs/platform/rules/branching.md)
- [`release`](../release/SKILL.md)
