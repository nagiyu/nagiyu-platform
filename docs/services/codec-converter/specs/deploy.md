---
sources:
  - infra/codec-converter/bin/codec-converter.ts
  - infra/codec-converter/lib/codec-converter-stack.ts
sources_hash: e11fe82b7b60cf05adab5dc18f0999db70f7ea3fb17f0eb5a967c8b0f16d5272
---

# Codec Converter のデプロイ先

Codec Converter の Web は Lambda (コンテナイメージ) の Function URL を CloudFront の背後に置いて公開する。変換の実行は AWS Batch が行う。アプリ本体のリソースは 1 つのスタックにまとまっている。

## ホスト名

| 環境 | ホスト名 |
|---|---|
| dev | `codec-converter.dev.nagiyu.com` |
| prod | `codec-converter.nagiyu.com` |

ホスト名は、共通のホスト名の組み立て関数ではなく、SSM のドメイン名 (`ACM_DOMAIN_NAME`) の値の前に `codec-converter.` を付けて作る (`infra/codec-converter/lib/codec-converter-stack.ts`)。SSM の値はアカウントごとに違い、dev アカウントでは `dev.nagiyu.com`、prod アカウントでは `nagiyu.com` が入る。そのため dev と prod で分岐せず同じ式で足りる。

DNS レコードは、dev だけ `NagiyuCodecConverterDev` が自分のスタックで ALIAS を作る。prod は shared の CNAME 一覧に入っており、このスタックでは作らない。共通のしくみは [デプロイ先 (platform)](../../../platform/specs/deploy.md) を参照する。

## スタック

`infra/codec-converter/bin/codec-converter.ts` が、次の順に作る。環境は CDK の context `env` (既定は `dev`) で決まり、`{Env}` は `Dev` / `Prod` である。

| 順 | スタック | 役割 | 含むリソース |
|---|---|---|---|
| 1 | `NagiyuCodecConverterECR{Env}` | Web のイメージの置き場 | ECR リポジトリ |
| 2 | `NagiyuCodecConverterBatchECR{Env}` | 変換ワーカーのイメージの置き場 | ECR リポジトリ |
| 3 | `NagiyuCodecConverter{Env}` | アプリ本体 | S3 バケット、DynamoDB テーブル、Lambda (Function URL つき)、AWS Batch、CloudFront、Route53 の ALIAS (dev のみ) |

## デプロイの流れ

デプロイは nagiyu/codec-converter のワークフローが行う。nagiyu-platform にはデプロイのワークフローを持たない。

## 理由

ECR のスタックを本体と分けるのは、本体より先にデプロイしてイメージを push できる状態にするためである。
