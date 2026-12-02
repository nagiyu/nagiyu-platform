---
sources:
  - infra/tools/bin/tools.ts
  - infra/tools/lib/cloudfront-stack.ts
sources_hash: fbccc23b85fb1f1ba299f66be91d6374f36d554a975d047082ac4f8452dd0ef5
---

# Tools のデプロイ先

Tools は、Web アプリ (Lambda の Function URL を CloudFront で配信) を AWS に載せる。dev と prod の両方にデプロイする。

## ホスト名

| 環境 | ホスト名 |
|---|---|
| dev | `tools.dev.nagiyu.com` |
| prod | `tools.nagiyu.com` |

DNS レコードは、dev は CloudFront の基底スタックが、prod は shared の CNAME が作る。詳しくは [DNS レコードの作り方](../../../platform/specs/deploy.md#dns-レコードの作り方) を参照。

## スタック

`infra/tools/bin/tools.ts` が、次の順に作る。環境は CDK の context `env` (既定は `dev`) で決まり、`{Env}` は `Dev` または `Prod`。

| 順 | スタック | 役割 | 含むリソース |
|---|---|---|---|
| 1 | `NagiyuToolsEcr{Env}` | イメージの置き場 | ECR リポジトリ |
| 2 | `NagiyuToolsLambda{Env}` | Web アプリの実行 | Lambda (Function URL つき) |
| 3 | `NagiyuToolsCloudFront{Env}` | Web アプリの配信 | CloudFront、Route53 の ALIAS (dev のみ) |

CloudFront のスタックは `us-east-1` に固定する (CloudFront の制約)。ほかのスタックのリージョンは、環境変数 `CDK_DEFAULT_REGION` で、未設定なら `us-east-1`。

## デプロイの流れ

デプロイは nagiyu/nagiyu-tools のワークフローが行う。nagiyu-platform にはデプロイのワークフローを持たない。
