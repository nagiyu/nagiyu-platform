---
name: release-check
description: リリースの条件を確かめ、満たしていればリリースの Issue を立てる。窓口が自分の版の最後の Issue を閉じたとき、進捗会議の担当や取次役が、リリースの取りこぼしを拾うときに使う。リリースそのものの進め方は release スキルにある。
---

# リリースの条件の確かめ方

版を持つ、外へ出したリポジトリで、リリースしてよい条件を確かめ、満たしていればリリースの Issue を立てる手順。決まり (条件、数えない Issue、確かめる場面) と理由は [リリースの規約](../../../docs/platform/rules/release.md) にあり、窓口の動きは [Issue の窓口の規約](../../../docs/platform/rules/issue-desk.md) の「版の最後の Issue を閉じたら」にある。**最初に両方を読む。** このスキルには手順だけを置き、規約と食い違ったら規約に従う。

nagiyu-platform とテンプレートは、マイルストーンもリリースも持たないので、使わない。

## 1. 条件を確かめる

規約の「リリースしてよいかは、完了したマイルストーンのうち、版がいちばん小さいもので決める」の条件を、上から順に確かめる。GitHub の操作は `gh api` の REST で行う。

- マイルストーンの無い、開いている Issue を探す。リリースの Issue、週次の探索的テストの Issue、配るものを変えない Issue は数えない。

    ```bash
    gh api -X GET search/issues -f q='repo:{owner}/{repo} is:issue is:open no:milestone' --jq '.items[] | "#\(.number) \(.title)"'
    ```

    数えない 3 種類は、マイルストーンを付けない決まりなので、この検索に必ず出る。リリースの Issue と週次の探索的テストの Issue はタイトルで、配るものを変えない Issue は本文のやることで見分ける。見分けられないものは数える。残りが 1 件でもあれば、条件を満たさない。
- 開いているマイルストーンを取り、版の形 (`vX.Y.Z`) の名前のものを、版の番号の順に並べる。`Backlogs` など、版の形でない名前は対象にしない。

    ```bash
    gh api "repos/{owner}/{repo}/milestones?state=open&per_page=100" --jq '.[] | "\(.number) \(.title) open=\(.open_issues) closed=\(.closed_issues)"'
    ```

- 各マイルストーンの Issue を、`milestone:vX.Y.Z is:issue` の検索で数える。完了しているもの (1 件以上あり、すべて閉じている) のうち、版がいちばん小さいものを選ぶ。
    - マイルストーンの `open_issues` と `closed_issues` は **PR も数える**。Issue 検索の件数と合わないときは、`milestone:vX.Y.Z is:pr` の検索で差分を説明する。Issue の完了は、Issue 検索の件数で判断する。
    - 数えない 3 種類は、マイルストーンを持たないので、ここには出ない。
- 選んだ版より小さい版のマイルストーンに、開いた Issue が無いことを確かめる。空のマイルストーンは止める理由にしない。
- master の版が、選んだ版より前であることを確かめる。版の置き場所は、リポジトリの README の「ブランチとリリース」にある。
- 窓口が呼ぶときは、自分が閉じた Issue のマイルストーンが、選んだ版と一致するかも見る。一致しなくてもリリースの条件は変わらず、選んだ版で進める。

条件を満たさなければ、何もせずに終わる。人に相談しない。

## 2. リリースの Issue を立てる

条件を満たしたら、その版のリリースの Issue が既にあるかを確かめる。あれば立てない。同じ版を 2 つの窓口が出そうとするのを防ぐためである。

```bash
gh api -X GET search/issues -f q='repo:{owner}/{repo} is:issue is:open in:title リリース vX.Y.Z' --jq '.items[] | "#\(.number) \(.title)"'
```

無ければ、次の本文で起票する。

- タイトルは `[Chore] vX.Y.Z をリリースする`。
- マイルストーンは付けない。リリースの Issue 自体がリリースの条件を止めないためである。
- 着手可能タイミングは「すぐ」と書く。
- 本文は次の形にする。

```
## 背景 (WHY)

完了したマイルストーン vX.Y.Z が、リリースしてよい条件 (nagiyu-platform の docs/platform/rules/release.md) を満たした。

## 出すもの

版: vX.Y.Z (マイルストーンの名前)

### マイルストーンの Issue

- #<番号> <表題>

## やること

vX.Y.Z としてリリースする。

## 着手可能タイミング

すぐ

## 範囲外

- 使う側の書き換え
```

起票したら、ラベル `claude` を付ける。ほかのラベルと別の操作で、最後に付ける (理由は [Issue の窓口の規約](../../../docs/platform/rules/issue-desk.md) の「ラベル `claude` は、ほかのラベルと別の操作で、最後に付ける」)。ラベルが無ければ、同じ名前で作ってから付ける。

```bash
gh api repos/{owner}/{repo}/labels/claude --jq .name || gh api repos/{owner}/{repo}/labels -f name=claude -f color=d97757 -f description="Claude の窓口に見てほしい" --jq .name
gh api repos/{owner}/{repo}/issues/<番号>/labels -f "labels[]=claude" --jq '.[].name'
```

## 関連

- [リリースの規約](../../../docs/platform/rules/release.md)
- [`release`](../release/SKILL.md): リリースの進め方
