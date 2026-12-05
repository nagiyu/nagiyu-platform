---
sources:
  - infra/livetalk/bin/livetalk.ts
  - infra/livetalk/lib/cloudfront-stack.ts
sources_hash: 1ca28f0554da8516c9e94410f8933ea7daad842a9247a48a2b7a1a86f1212f71
---

# LiveTalk のデプロイ先

LiveTalk の Web は共有の ECS クラスター上の Fargate サービスとして動き、専用の ALB を経由して CloudFront から公開される。バッチは Lambda + EventBridge で動く。スタックはすべて `us-east-1` に作られる。

## ホスト名

| 環境 | ホスト名 |
|---|---|
| dev | `live-talk.dev.nagiyu.com` |
| prod | `live-talk.nagiyu.com` |

サービスのディレクトリ名は `livetalk` だが、サブドメインは dev も prod も `live-talk` である。`infra/livetalk/lib/cloudfront-stack.ts` が `live-talk` を直接書き、CloudFront のカスタムドメインと Route53 の ALIAS の相対名を決める。ホスト名の組み立ては [デプロイ先 (platform)](../../../platform/specs/deploy.md) に従う。

DNS レコードは、環境によらず `NagiyuLiveTalkCloudFront{Env}` が自分のスタックで ALIAS を作る。shared の prod 用 CNAME 一覧には入っていない。

## スタック

`infra/livetalk/bin/livetalk.ts` が、次の順に作る。環境は環境変数 `ENVIRONMENT` (既定は `dev`) で決まり、`{Env}` は `Dev` / `Prod` である。

| 順 | スタック | 役割 | 含むリソース |
|---|---|---|---|
| 1 | `NagiyuLiveTalkEcr{Env}` | Web のイメージの置き場 | ECR リポジトリ |
| 2 | `NagiyuLiveTalkBatchEcr{Env}` | バッチのイメージの置き場 | ECR リポジトリ |
| 3 | `NagiyuLiveTalkSecrets{Env}` | シークレット | Secrets Manager のシークレット |
| 4 | `NagiyuLiveTalkAlb{Env}` | Web の入口 | ALB |
| 5 | `NagiyuLiveTalkDynamoDB{Env}` | データの保存先 | DynamoDB テーブル |
| 6 | `NagiyuLiveTalkService{Env}` | Web の実行 | 共有クラスター上の ECS サービス (Fargate) |
| 7 | `NagiyuLiveTalkCloudFront{Env}` | 公開の入口と DNS | CloudFront、S3 バケット、Route53 の ALIAS |
| 8 | `NagiyuLiveTalkBatch{Env}` | 定期バッチ | Lambda、EventBridge ルール |
| 9 | `NagiyuLiveTalkAlarms{Env}` | 監視 | CloudWatch アラーム |

## デプロイの流れ

デプロイは nagiyu/livetalk のワークフローが行う。nagiyu-platform にはデプロイのワークフローを持たない。

## 理由

- リージョンを `us-east-1` に固定する。CloudFront の証明書が `us-east-1` にあり ([DNS と証明書](../../../platform/specs/resource/dns-certificate.md))、CloudFront のスタックをそのリージョンに作る必要があるため。サービスのほかのスタックも、同じリージョンにそろえる
