---
sources:
  - infra/shared/lib/reports-hosting-stack.ts
  - infra/root/cloudfront-stack.ts
  - infra/root/cloudfront-lambda-stack.ts
  - infra/codec-converter/lib/codec-converter-stack.ts
  - infra/livetalk/lib/cloudfront-stack.ts
sources_hash: eaf15979b1735695378f215f072685cc44811c3f38f7a09e79a02d3c41f99843
---

# CloudFront の共通部品の使い方

Lambda の Function URL をオリジンにする CloudFront ディストリビューションの共通部品 (`CloudFrontStackBase` と `createResponseHeadersPolicy`) を、このリポジトリのスタックがどう使うか。部品の既定値、OAC、Lambda@Edge、レスポンスヘッダーポリシーの振る舞いは、[CloudFront](https://github.com/nagiyu/nagiyu-infra-common/blob/develop/docs/cloudfront.md) にある。サービスの文書は、そこの既定値を前提にして、差分だけを書く。

ホスト名、dev の ALIAS レコード、prod の CNAME は[デプロイ先](../deploy.md)にある。OAC と Lambda@Edge の使い分けは[デプロイ先の「Function URL の配信 (OAC)」](../deploy.md#function-url-の配信-oac)にある。

## レスポンスヘッダーポリシーの使い方

`CloudFrontStackBase` を使わず、`createResponseHeadersPolicy` を直接呼ぶスタックもある (Portal の prod の `infra/root/cloudfront-stack.ts`、LiveTalk、codec-converter、E2E レポート)。

X-Frame-Options を `SAMEORIGIN` にするのは、E2E レポート (shared) だけ。自身のフレームを表示するため、`DENY` では表示できない。`CloudFrontStackBase` は指定を渡さず常に `DENY` なので、`SAMEORIGIN` にするには `createResponseHeadersPolicy` を直接呼ぶ。

### noindex

検索エンジンに載せないため、Portal 以外のサービスは noindex を有効にする。Portal は、Lambda で動く dev (`infra/root/cloudfront-lambda-stack.ts`) が noindex を有効にし、ALB と ECS で動く prod (`infra/root/cloudfront-stack.ts`) は noindex にしない (検索エンジンに載せる)。
