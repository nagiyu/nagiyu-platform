---
sources:
  - infra/share-together/bin/share-together.ts
  - infra/share-together/lib/cloudfront-stack.ts
sources_hash: 4c929144b73787496586d1812eda2ce8d6f915d481b42a1621ce11f4a1b73606
---

# share-together のデプロイ先

share-together は、Web アプリ (Lambda の Function URL を CloudFront で配信) を AWS に載せる。dev と prod の両方にデプロイする。

## ホスト名

| 環境 | ホスト名 |
|---|---|
| dev | `share-together.dev.nagiyu.com` |
| prod | `share-together.nagiyu.com` |

DNS レコードは、dev は CloudFront の基底スタックが、prod は shared の CNAME が作る。詳しくは [DNS レコードの作り方](../../../platform/specs/deploy.md#dns-レコードの作り方) を参照。

## スタック

`infra/share-together/bin/share-together.ts` が、次の順に作る。環境は CDK の context `env` (既定は `dev`) で決まり、`{Env}` は `Dev` または `Prod`。

| 順 | スタック | 役割 | 含むリソース |
|---|---|---|---|
| 1 | `NagiyuShareTogetherDynamoDB{Env}` | データの保存 | DynamoDB テーブル |
| 2 | `NagiyuShareTogetherECR{Env}` | イメージの置き場 | ECR リポジトリ |
| 3 | `NagiyuShareTogetherLambda{Env}` | Web アプリの実行 | Lambda (Function URL つき) |
| 4 | `NagiyuShareTogetherCloudFront{Env}` | Web アプリの配信 | CloudFront、Route53 の ALIAS (dev のみ) |

CloudFront のスタックは `us-east-1` に固定する (CloudFront の制約)。ほかのスタックのリージョンは、環境変数 `CDK_DEFAULT_REGION` で、未設定なら `us-east-1`。

## デプロイの流れ

デプロイは nagiyu/share-together のワークフローが行う。nagiyu-platform にはデプロイのワークフローを持たない。
