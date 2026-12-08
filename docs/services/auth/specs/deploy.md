---
sources:
  - infra/auth/bin/auth.ts
  - infra/auth/lib/cloudfront-stack.ts
sources_hash: 1367db66b5f7e999c51c73444a96c52a20642ea3040babe8a35aabae9b1b48e8
---

# Auth のデプロイ先

Auth は、全サービスの認証を担う Web アプリ (Lambda の Function URL を CloudFront で配信) を AWS に載せる。dev と prod の両方にデプロイする。

## ホスト名

| 環境 | ホスト名 |
|---|---|
| dev | `auth.dev.nagiyu.com` |
| prod | `auth.nagiyu.com` |

DNS レコードは、dev は CloudFront の基底スタックが、prod は shared の CNAME が作る。詳しくは [DNS レコードの作り方](../../../platform/specs/deploy.md#dns-レコードの作り方) を参照。

## スタック

`infra/auth/bin/auth.ts` が、次の順に作る。環境は CDK の context `env` (既定は `dev`) で決まり、`{Env}` は `Dev` または `Prod`。

| 順 | スタック | 役割 | 含むリソース |
|---|---|---|---|
| 1 | `NagiyuAuthDynamoDB{Env}` | ユーザー情報の保存 | DynamoDB テーブル |
| 2 | `NagiyuAuthSecrets{Env}` | 認証のシークレット | Secrets Manager のシークレット |
| 3 | `NagiyuAuthStripeSecrets{Env}` | 決済のシークレット | Secrets Manager のシークレット |
| 4 | `NagiyuAuthECR{Env}` | イメージの置き場 | ECR リポジトリ |
| 5 | `NagiyuAuthLambda{Env}` | Web アプリの実行 | Lambda (Function URL つき) |
| 6 | `NagiyuAuthCloudFront{Env}` | Web アプリの配信 | CloudFront、Route53 の ALIAS (dev のみ) |

- CloudFront のスタックは `us-east-1` に固定する (CloudFront の制約)。ほかのスタックのリージョンは、環境変数 `CDK_DEFAULT_REGION` で、未設定なら `us-east-1`。

## デプロイの流れ

デプロイは nagiyu/nagiyu-auth のワークフローが行う。nagiyu-platform にはデプロイのワークフローを持たない。
