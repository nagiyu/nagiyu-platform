---
sources:
  - .github/workflows/all-verify.yml
sources_hash: d22df0894d7d3ee99dbcc3f27edfef4fdb3aa17ac85b5931905dfc3f38a9035d
---

# 全体の lint と format の検査

`develop` と `master` 向けの PR で、全ワークスペースの lint と format の検査を行い、結果を PR のコメントに書く。

## 起点

| きっかけ | 条件 |
|---|---|
| `pull_request` | 向き先が `develop` または `master`。変更したファイルでは絞らない (どのファイルの変更でも走る) |

同じ PR の古いコミットの run は打ち切る。

## 処理

```mermaid
flowchart LR
    L["lint"] --> R["report"]
    F["format-check"] --> R
```

| ジョブ | 内容 |
|---|---|
| `lint` | 共通イメージ (`base`) の上で、`setup-node` (`skip-setup-node: 'true'`) で依存を入れ、ルートで `npm run lint` を実行する |
| `format-check` | 同じ環境で、依存を入れ、ルートで `npm run format:check` を実行する |
| `report` | `lint` と `format-check` の結果を PR にコメントする (常に動く) |

- ルートの `lint` と `format:check` は、全ワークスペースの同名のスクリプトを呼ぶ (`npm run <名前> --workspaces --if-present`)。スクリプトを持たないワークスペースは飛ばす。
- 2 つのジョブは並列に動く。
- 共通イメージとタグは[CI 共通イメージのビルドと公開](./ci-image-build.md)にある。

### 報告

`report` ジョブが、`report-verify-results` に `display-name: All Workspaces` を渡して、PR にコメントを投稿する。`if: always()` で、ほかのジョブがすべて終わってから動く。

| 項目 | 内容 |
|---|---|
| 集めるジョブ | 同じ run、同じ試行の、完了済みのジョブすべて (Actions API で取る)。`needs` に挙げたジョブではなく、run のジョブを数える。報告ジョブ自身は未完了なので入らない |
| 成功扱い | `success`、`skipped`、`neutral`。`cancelled` と `timed_out` は失敗 |
| コメント | 表 (ジョブ名、状態) の末尾に run へのリンクを付ける。run ごとに新しいコメントを足す (既存のコメントは更新しない) |
| PR がない起動 | コメントを投稿せず終わる |
| 状態の絵文字 | `success` ✅、`failure` ❌、`cancelled` ⚠️、`skipped` ⏭️、それ以外 ❓ |

見出しは `## <✅ か ❌> [All Workspaces] Verification <Passed か Failed>`。`fast-full` と `e2e-report-key` を渡さないため、見出しは Fast と Full で出し分けず、レポートへのリンクの列もない。

## 失敗したとき

| 場面 | 結果 |
|---|---|
| lint または format の検査が失敗 | そのジョブが失敗し、PR のコメントに「Failed」と書く。もう一方のジョブは続ける |

## 理由

- E2E と同じ OS と Node で検査するため、共通イメージの上で動かす。検査で通ったものが、環境の差で落ちることを避ける。
- 古いコミットに対する検査は不要なため、新しい run が来たら打ち切る。
