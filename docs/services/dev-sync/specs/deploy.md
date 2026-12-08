---
sources:
  - infra/dev-sync/bin/dev-sync.ts
sources_hash: dcd9777335fdf896df67b4cfff184014d86f8fb6a55f8a54eebd2125ff8a01c5
---

# dev-sync のデプロイ先

dev-sync は、prod の DynamoDB テーブルの内容を dev のテーブルへ写す Lambda と、それを定期的に起動する EventBridge Scheduler である。デプロイのワークフローは持たない。

## ホスト名

なし。dev-sync は公開ホストを持たない。HTTP の入口がなく、Lambda を EventBridge Scheduler が起動するだけだからである。CloudFront も DNS レコードも作らない。

## スタック

`infra/dev-sync/bin/dev-sync.ts` が、次の順に作る。環境は CDK の context `env` (既定は `dev`) で決まり、`{Env}` は `Dev` / `Prod` を受け付ける。作られているのは `Dev` のスタックである。

| 順 | スタック | 役割 | 含むリソース |
|---|---|---|---|
| 1 | `NagiyuDevSyncECR{Env}` | 同期 Lambda のイメージの置き場 | ECR リポジトリ |
| 2 | `NagiyuDevSync{Env}` | 同期の実行と起動 | Lambda、EventBridge Scheduler のスケジュール |
