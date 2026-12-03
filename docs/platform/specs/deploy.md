---
sources:
  - .github/actions/setup-environment/action.yml
  - .github/actions/get-stack-output/action.yml
  - .github/actions/get-stack-output/get-stack-output.sh
  - .github/actions/health-check/action.yml
  - .github/actions/health-check/health-check.sh
  - .github/actions/setup-cdk/action.yml
  - infra/shared/bin/shared.ts
  - infra/shared/lib/account-scope.ts
  - infra/shared/lib/stack-plan.ts
  - infra/shared/lib/route53-records-stack.ts
  - infra/shared/lib/route53-stack.ts
  - infra/shared/lib/reports-hosting-stack.ts
  - .github/workflows/shared-deploy.yml
sources_hash: 13725175fc9eae0ed1a2847b76fe85ecd0cb8f90eedd977a3ac231e2ccbf604d
---

# shared のデプロイ先

shared は、全サービスが使う基盤 (VPC、DNS、証明書、IAM、ECS クラスター、エラーイベントのテーブル、E2E レポートの置き場) を AWS に載せる。このほか、全サービスのデプロイ先に共通するしくみ (ホスト名の決め方、DNS レコードの作り方、環境の切り替え) もここに書く。

## ホスト名

| 対象 | dev | prod |
|---|---|---|
| E2E レポート (shared) | `reports.dev.nagiyu.com` | `reports.nagiyu.com` |

DNS レコードは、自分のスタックが ALIAS で作る (環境によらない)。

## 共通のしくみ

### ホスト名の決め方

ホスト名の規則 (`getCloudFrontDomainName`) と、CloudFront の基底スタックが `cloudfrontConfig.domainName` を省略したときにこれで決めることは、[命名](https://github.com/nagiyu/nagiyu-infra-common/blob/develop/docs/naming.md)と [CloudFront](https://github.com/nagiyu/nagiyu-infra-common/blob/develop/docs/cloudfront.md)にある。

このリポジトリで規則から外れるものは次のとおり。

| サービス | ホスト名の決め方 |
|---|---|
| ポータル | `domainName` にルートドメインそのものを指定する |
| quick-clip | `domainName` に、規則の関数の結果を明示して渡す (値は規則と同じ) |
| codec-converter | 規則の関数を使わず、SSM の `ACM_DOMAIN_NAME` (prod アカウントでは `nagiyu.com`、dev アカウントでは `dev.nagiyu.com`) から `codec-converter.<値>` を組み立てる |

### DNS レコードの作り方

DNS レコードの作り方は 4 通りある。サービスの文書は、どれに当たるかだけを書く。

| 通り | 内容 | 当たるもの |
|---|---|---|
| 基底スタック + shared の CNAME | dev は基底スタック自身が、dev のゾーンに CloudFront 向けの ALIAS (A) を作る。prod は、shared の `NagiyuSharedRoute53Records` が CNAME を持つ (サービスのスタックは prod のレコードを作らない) | CloudFront の基底スタックに乗るサービス (admin、auth、quick-clip、stock-tracker) |
| 基底スタック + shared の apex の ALIAS | dev は基底スタックが ALIAS を作る。prod は、shared の `NagiyuSharedRoute53Records` が apex に ALIAS を持つ (apex には CNAME を作れない) | ポータル |
| 自分のスタックで ALIAS | 環境によらず、自分のスタックが ALIAS を作る | livetalk、shared の E2E レポート |
| dev だけ自分のスタック | dev は自分のスタックが ALIAS を作る。prod は shared の CNAME | codec-converter |

ALIAS の作り方 (ゾーンを SSM から引くこと) は [CloudFront の ALIAS レコード](https://github.com/nagiyu/nagiyu-infra-common/blob/develop/docs/cloudfront.md#alias-レコード)に、基底スタックが dev に作るレコードの名前の決め方は [dev の ALIAS レコード](https://github.com/nagiyu/nagiyu-infra-common/blob/develop/docs/cloudfront.md#dev-の-alias-レコード)にある。ゾーンの ID と名前の SSM パラメータは、shared の Route53 スタックが書く。

### prod の CNAME と apex

`infra/shared/lib/route53-records-stack.ts` (prod アカウントだけに作る) が、prod のゾーン `nagiyu.com` に次のレコードを持つ。CNAME の向き先は CloudFront のディストリビューションのドメインで、コードに直書きしてある (TTL は 300 秒)。

| 種類 | 名前 | 内容 |
|---|---|---|
| CNAME | `tools` `auth` `admin` `quick-clip` `stock-tracker` `share-together` `niconico-mylist-assistant` `codec-converter` | 各サービスの CloudFront。`tools` は nagiyu/nagiyu-tools の、`niconico-mylist-assistant` は nagiyu/nagiyu-niconico-mylist-assistant の、`share-together` は nagiyu/share-together のスタックの CloudFront を向く |
| ALIAS (A) | apex (`nagiyu.com`) | ポータルの CloudFront (CNAME は apex に作れない) |
| NS | `dev` | dev アカウントのゾーン (`dev.nagiyu.com`) への委任。4 つのネームサーバー |
| CNAME | Google Search Console の所有確認用 | Google への向き先 |
| CNAME | ACM 証明書の DNS 検証用 | ACM への向き先 |

prod のレコードは、サービスの CloudFront を作り直してドメインが変わったとき、ここを手で直す必要がある。dev のゾーンを作り直してネームサーバーが変わったときも、NS の値を直す。

### dev と prod の切り替え

`.github/actions/setup-environment/action.yml` が、デプロイの環境を決める。

| 起点 | 環境 |
|---|---|
| 手動実行 | 入力した環境 (空なら dev) |
| `master` への push | prod |
| それ以外 (develop、`integration/**`) | dev |

出力は `environment` (`dev` / `prod`) と `stack-suffix` (`Dev` / `Prod`)。スタック名は、おおむね `Nagiyu<サービス名><役割><stack-suffix>` の形になる。例外は、suffix のない shared のスタック、`NagiyuE2eReportsHosting`、役割のない `NagiyuCodecConverterDev`、サービス名が `Root` になるポータルの `NagiyuRoot*` である。

ワークフローのジョブは、同じ規則で選んだ GitHub Environment (dev / prod。dev-sync は常に dev) の変数 `AWS_ROLE_ARN` のロールで AWS に入る。dev と prod は別の AWS アカウントで、ロールがどちらのアカウントに入るかを決める。CDK のアプリは、環境を context の `env` で受け取る。livetalk (`infra/livetalk/bin/livetalk.ts`) とポータル (`infra/bin/nagiyu-platform.ts`) だけは、環境変数 `ENVIRONMENT` で受け取る。

### Function URL の配信 (OAC)

CloudFront は、Lambda の Function URL を OAC (Origin Access Control) つきのオリジンで呼ぶ。基底スタック (`CloudFrontStackBase`) に乗るサービスと、codec-converter が当たる。OAC のオリジン、本文のハッシュを付ける Lambda@Edge、Function URL の認証は [CloudFront](https://github.com/nagiyu/nagiyu-infra-common/blob/develop/docs/cloudfront.md#function-url-のオリジン-oac) と [Lambda 関数](https://github.com/nagiyu/nagiyu-infra-common/blob/develop/docs/lambda-function.md#cloudfront-からの呼び出し権限)にある。

CloudFront から Function URL を呼ぶ許可 (`grantCloudFrontInvoke`) の `sourceArn` は、呼び出し側で決まる。

| 呼び出し側 | `sourceArn` |
|---|---|
| `LambdaStackBase` (Function URL を有効にしたとき)、stock-tracker の Lambda のスタック | このアカウントの全ディストリビューション。配信は Lambda のスタックより後に別スタックで作られ、配信の ARN を参照すると循環するため |
| codec-converter | 自分の配信の ARN。Lambda と配信が同じスタックにあるため絞れる |

Lambda@Edge (本文のハッシュ) を付ける behavior は次のとおり。

| 配信 | 付ける behavior | 付けない behavior |
|---|---|---|
| 基底スタック | 既定の behavior (全パス) | なし (behavior は既定の 1 つだけ) |
| codec-converter | 既定の behavior と `/api/*` | `/_next/static/*` と `/favicon.ico` (GET / HEAD だけで本文が無い) |

Lambda@Edge の複製は、配信から外したあとも数時間残る。その間は関数を消せないため、配信のスタックの削除や作り直しはすぐには終わらない。

### ヘルスチェック

`.github/actions/health-check/action.yml` が、呼び出し側が渡した URL (`base-url`) にパスを足して GET し、200 が返るまで再試行する。既定のパスは `/api/health`、最大 10 回、間隔 10 秒で、尽きたらジョブを失敗させる。再試行と失敗の扱いは `.github/actions/health-check/health-check.sh` が決める。URL が空のときも失敗させる。

叩く先はサービスごとに違う (ALB の DNS 名、CloudFront のドメイン)。Lambda の Function URL を CloudFront で配信するサービスは、Function URL ではなく CloudFront のドメインを叩く。署名つきの経路 (上の「Function URL の配信 (OAC)」) を含めて確かめるためである。サービスの文書は、どこを叩くか (またはヘルスチェックがないこと) だけを書く。

CloudFront のドメインは、`.github/actions/get-stack-output/action.yml` が CloudFormation のスタックの出力から取る (スタック名、`OutputKey`、リージョン (既定 `us-east-1`) を渡す)。呼び出し側は、取れた値 (`value`) の前に `https://` を付けて `base-url` に渡す。`aws cloudformation describe-stacks` の失敗はそのまま失敗にする。スタックにそのキーの出力がなく値が空、または `None` (`--output text` がキーの無いときに返す) のときは、スタック名とキーを示して失敗させる (`.github/actions/get-stack-output/get-stack-output.sh`)。空の値を後ろに渡すと、ヘルスチェックの手前で欠落に気づけないためである。

### CDK を動かすジョブの前段

CDK を動かすジョブ (bootstrap、synth、deploy) の前段は、`.github/actions/setup-cdk/action.yml` が受け持つ。次の順に行う。

| 順 | 処理 |
|---|---|
| 1 | 依存のインストール (Node はイメージのものを使う) |
| 2 | サービスの infra のビルド (`infra-workspace` を渡したときだけ) |
| 3 | AWS の認証 (`role-to-assume` は呼び出し側が渡す。`aws-region` の既定は `us-east-1`) |

shared は ts-node で動くので `infra-workspace` を渡さない。`role-to-assume` を入力にするのは、composite action の中からは `vars` を読めないためである。

### ECR リポジトリ

サービスの ECR リポジトリは、`EcrStackBase` が作る。既定値と、スタックを消したときの扱いは [ECR リポジトリ](https://github.com/nagiyu/nagiyu-infra-common/blob/develop/docs/ecr.md)にある。サービスのスタック一覧は、ECR のスタックがあることだけを書く。

## スタック

### shared

`infra/shared/bin/shared.ts` が、次の順に作る。`{Env}` は CDK の context `env` (既定は `dev`) で、`Dev` または `Prod`。リージョンは `us-east-1` (環境変数で変えられる)。

デプロイ先のアカウントは、`CDK_DEFAULT_ACCOUNT` が prod のアカウントと dev のアカウントのどちらかで決まる (どちらでもなければエラー)。認証情報がない合成では、context の `accountScope` (既定は prod) を使う。dev アカウントには dev の資材だけを置く (dev アカウントで `env=prod` はエラー)。

| 順 | スタック | 範囲 | 役割 | 含むリソース |
|---|---|---|---|---|
| 1 | `NagiyuSharedVpc{Env}` | 両方 | VPC | VPC、サブネット |
| 2 | `NagiyuSharedRoute53` | 両方 | ホストゾーン | Route53 のパブリックホストゾーン (prod は `nagiyu.com`、dev アカウントは `dev.nagiyu.com`)。ゾーンの ID と名前を SSM に書く |
| 3 | `NagiyuSharedAcm` | 両方 | 証明書 | ACM 証明書 (`us-east-1`) |
| 4 | `NagiyuSharedRoute53Records` | prod のみ | prod の DNS レコード | 「prod の CNAME と apex」の表のレコード |
| 5 | `NagiyuSharedIamCore`、`NagiyuSharedIamApplication`、`NagiyuSharedIamContainer`、`NagiyuSharedIamIntegration` | 両方 | デプロイ用の IAM ポリシー | IAM の管理ポリシー |
| 6 | `NagiyuSharedIamClaudeReadonly` | 両方 | Claude の閲覧専用ポリシー | IAM の管理ポリシー |
| 7 | `NagiyuSharedIamClaude` | 両方 | Claude 用のロール | IAM のロール (prod アカウントにはユーザーも) |
| 8 | `NagiyuSharedIamGitHubOidc` | 両方 | GitHub Actions のロール | OIDC プロバイダー、IAM のロール。prod のロールは prod アカウント、dev と PR のロールは dev アカウントに置く |
| 9 | `NagiyuSharedDevSyncSourceReader` | prod のみ | dev-sync の読み取りロール | IAM のロール |
| 10 | `NagiyuSharedEcsCluster{Env}` | 両方 | 共有 ECS クラスター | ECS クラスター |
| 11 | `NagiyuErrorEventsTable{Env}` | 両方 | エラーイベントのテーブル | DynamoDB テーブル。全サービスが書き、Admin が読む |
| 12 | `NagiyuE2eReportsHosting` | 両方 | E2E レポートの置き場 | S3 バケット、CloudFront、`reports` の ALIAS。ホスト名は `reports.<ゾーン名>` |

## デプロイの流れ

### shared

`.github/workflows/shared-deploy.yml` が行う。

| 項目 | 内容 |
|---|---|
| トリガー | develop・`integration/**`・master への push (`infra/shared/**`、`package.json`、`package-lock.json`、`.node-version`、このワークフローと、使う composite action が変わったとき)。手動実行 (dev か prod を選ぶ) |
| デプロイ先の環境 | 「dev と prod の切り替え」の規則 |
| 並行実行 | 環境ごとに直列化する。実行中の run は止めず、待機中は最新だけ残す |

```mermaid
flowchart TD
    A[push または手動実行] --> B[依存のインストール + AWS の認証]
    B --> C[環境の決定]
    C --> D[CDK Bootstrap]
    D --> E[CDK Synth --all]
    E --> F[CDK Deploy --all]
    F --> G[Summary]
```

ジョブは `deploy` の 1 つで、上の順に進む。シークレット `DOMAIN_NAME` を CDK に渡す。デプロイは `--all` で、承認を求めずに全スタックを更新する。ヘルスチェックはない。

## 理由

- dev アカウントに prod のロールを置かず、prod アカウントに dev と PR のロールを置かないのは、prod アカウントに dev や PR のロールがあると、dev の環境や pull_request の文脈から prod のアカウントを操作できてしまい、アカウントを分けた効果が薄れるため。
- IAM のデプロイ用ポリシーを 4 つのスタックに分けるのは、管理ポリシーのサイズに上限があるため。
- dev のゾーンを dev アカウントに置き、prod のゾーンからは NS で委任するのは、dev の DNS レコードと証明書の検証を dev アカウントの中で完結させるため。dev でサービスを足しても、prod の DNS は変わらない。
- サービスのスタックが prod の DNS レコードを作らないのは、prod のレコードを shared の CNAME で管理しているため。dev は基底スタックが ALIAS を作る。
