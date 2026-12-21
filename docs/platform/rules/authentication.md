---
sources: []
---

# 認証の規約

Auth サービスにログインを集約し、各サービス (Consumer) がそのセッションを使うときの規則と、その理由。ロールがセッションに載り再取得される仕組みと、反映の遅れは nagiyu/nagiyu-auth の `docs/specs/term/session-roles.md` に、`/refresh` は同じリポジトリの `docs/specs/screen/refresh.md` にある。強制している設定ファイルはなく、レビューで守らせるため、出典は持たない。

## 構成

### ログインは Auth サービスに集約し、Consumer は共有のセッション Cookie を検証するだけにする

OAuth プロバイダーとのやりとりと、セッション Cookie の発行は Auth サービスだけが行う。Consumer は `providers: []` で NextAuth を構成し、Auth が発行した JWT を検証する。`.nagiyu.com` (dev は `.dev.nagiyu.com`) の配下で Cookie を共有することで、サービス間のシングルサインオンになる。

### NextAuth の設定は `@nagiyu/nextjs` の関数で作る

Auth サービスは `createAuthConfig`、Consumer は `createServiceAuthConfig` を使う。Cookie・セッション・コールバックの共通部分をサービス側で個別に定義しない。サービスごとに定義すると、Cookie の名前やドメインがずれてシングルサインオンが壊れる。使い方と Cookie の中身は nagiyu/nagiyu-nextjs の `docs/auth-config.md` にある。

### セッションの取得は `createSessionGetter` を使う

セッションの変換やテストセッションの生成をサービス側に持たない。使い方は nagiyu/nagiyu-nextjs の `docs/session.md` にある。

### Consumer は自分でロールを再取得しない

Consumer は DynamoDB を参照せず、共有 Cookie の JWT に入っているロールを読むだけにする。ロールの再取得は Auth サービスに集約し、Consumer が DynamoDB を参照せずに済むようにする。

### `AUTH_SECRET` は全サービスで同じ値にする

共有 Cookie の JWT を、発行する Auth と検証する Consumer が同じ鍵で扱うため。値は Auth サービスの Secrets Manager のシークレット (`nagiyu-auth-nextauth-secret-{環境}`) である。Lambda のサービスは、デプロイのワークフローが読んで CDK の Context で渡す ([ワークフローを書くときの規約](workflows.md))。

## NextAuth のルートハンドラー

### Consumer の `[...nextauth]/route.ts` は GET だけを公開し、POST を出さない

`/api/auth/session` を返すため GET は公開する。クライアントの `useSession()` が `/api/auth/session` を fetch してセッションを得るので、GET がないとヘッダーのアカウントメニューなどが動かない。GET は `createClientSessionGetHandler` で包む。`SKIP_AUTH_CHECK=true` のとき、サーバー側のセッション取得とロールの見え方をそろえたテスト用セッションを返すため。

POST (サインアウトなど) を出さないのは、サインアウトを Cookie の発行元である Auth に集約しているため (全 Consumer の `route.ts` が同じ方針をコメントしている)。Consumer が受けると、内部ホスト名 (`ip-10-x-x-x.ec2.internal` など) へリダイレクトされ、`ERR_NAME_NOT_RESOLVED` で失敗する。この内部ホスト名は、ALB 配下の ECS で NextAuth が自分のベース URL を持たないときに出るもので、Lambda の Consumer で同じ失敗が起きることは確かめていない。

Auth サービスのルートハンドラーは GET と POST の両方を公開する。

### ECS で動くサービスは、`AUTH_URL` に自サービスの公開 URL を設定する

未設定だと、ECS コンテナの内部ホスト名が NextAuth のベース URL に使われ、サインインとセッション検証のリダイレクトが失敗する。ミドルウェアが権限なしのリダイレクトやサインイン後の戻り先を組み立てるときも、`request.url` が内部ホストになりうるため、公開 URL の `APP_URL` を優先する。

## サインイン・サインアウト

### サインアウトは Auth サービスに集約する

Consumer はサインアウトの処理を持たず、Auth のサインアウトの URL (`callbackUrl` つき) へ遷移させる。URL は `@nagiyu/ui` の `buildSignOutUrl` で作る (nagiyu/nagiyu-ui の `docs/auth-urls.md`)。理由は、上のルートハンドラーの規則のとおり。

### 外から渡される `callbackUrl` は検証してから使う

オープンリダイレクトを防ぐため。`isAllowedNagiyuRedirectUrl` で、プラットフォームの中を指す URL だけを許す (nagiyu/nagiyu-common の `docs/redirect-url.md`)。

## 認証と権限の確認

### 通すかどうかは、ミドルウェアに頼らず、ページ・Server Action・ルートハンドラーで確かめる

ログインや権限が要るページ・操作では、セッションがあることと、求める権限があることを、ページ・Server Action・ルートハンドラーで必ず確かめる。ページで確かめるとは、ページを返すサーバー側で確かめることを指す。ミドルウェアで確かめていても、これを省く理由にしない。権限は `hasPermission` で見る。ページでは、その中の Server Component で見てもよい。

ミドルウェアだけを関門にすると、ミドルウェアがすり抜けられたとき、そのまま権限のない読み書きになるため。Next.js は、ミドルウェア (Next.js の呼び方では Proxy) を認可の境界として扱わず、すり抜けを脆弱性として扱わずに、通常のバグとして通常のリリースで直す。認可は、ミドルウェアではなく、Server Component・Server Action・ルートハンドラーなどデータの近くで行うよう勧め、その勧めに従うアプリはすり抜けられても影響を受けない、としている ([Next.js のセキュリティリリースの告知](https://nextjs.org/blog/december-2026-security-release))。

### クライアントでの権限の判定は表示の出し分けにだけ使い、通すかどうかはサーバーで決める

通すかどうかは、上の「通すかどうかは、ミドルウェアに頼らず、ページ・Server Action・ルートハンドラーで確かめる」の規則のとおり、ミドルウェアではなくサーバー側のページ・Server Action・ルートハンドラーで確かめる。クライアントの判定は、ボタンやメニューを出すかどうかにだけ使う。クライアントのコードと、そこで見える判定の結果は利用者が書き換えられ、サーバーで確かめないと権限のない操作が通るため。

### 未認証のアクセスをサインインへ誘導するのは、全ページでログインが必須なサービスではミドルウェアに任せる

ミドルウェアは `createAuthMiddleware()` で作り、個別に実装しない。ミドルウェアはリクエストごとに働くので、未認証のアクセスを Auth のサインインへ誘導する処理を、ページごとに書かずに済む。この誘導は、ページ・Server Action・ルートハンドラーでの確認の代わりにはならない。公開するパスは `publicPaths` / `isPublicPath` で指定する。使い方は nagiyu/nagiyu-nextjs の `docs/auth-middleware.md` にある。

ログインが任意のサービスは、ミドルウェアを置かず、ページ・Server Action・ルートハンドラーで必要なときにセッションを確かめる。

### 全ページで同じ権限を求めるサービスは、ミドルウェアに `requiredPermission` を足してよいが、それでページ・Server Action・ルートハンドラーでの確認を省かない

足すと、権限のないページアクセスを、ページに届く前に `/forbidden` へ送れる。確認を省かないのは、上の「通すかどうかは、ミドルウェアに頼らず、ページ・Server Action・ルートハンドラーで確かめる」の規則のとおりである。

`requiredPermission` は、認証済みのユーザーに求める権限を 1 つだけ受け取る。ページごとに求める権限が違うサービスは、ミドルウェアでは認証だけを扱う。

### ログイン済みで権限がないユーザーには、ページでは `AccessDeniedView` を表示し、`/api` 配下では JSON の 403 を返す

ページでは、権限がない旨の 1 行表示や、無関係なページへのリダイレクトにはしない。`AccessDeniedView` の「アクセスを更新」から Auth の `/refresh` を経て元のページへ戻れるので、管理者が権限を付与したあとに、サインアウトせずに反映できる。部品の振る舞いは nagiyu/nagiyu-ui の `docs/feedback-views.md` にある。

ページでの表示のしかたは、ミドルウェアにも `requiredPermission` を足しているかで 2 通りある。どちらの場合も、ページ自身は権限を確かめ、権限がなければ、リダイレクトせずに URL を変えないまま `AccessDeniedView` を返す。ページ自身が返した `AccessDeniedView` の戻り先は、ボタンを押した時点の URL になる。

- **足していない場合**: 権限のないアクセスには、ページが返す `AccessDeniedView` だけが出る。
- **足している場合**: 権限のないページアクセスは、ページに届く前に、ミドルウェアが `/forbidden?from=<元のパス>` へリダイレクトする。`/forbidden` は `AccessDeniedView` を出すためのページで、公開パスにし、`from` から戻り先を組み立てて `AccessDeniedView` に渡す。

`/api` 配下は画面を出さず、JSON の 403 を返す。呼び出し側がステータスで分岐できるようにするため。

この規約が返し方を決めるのは、ページと `/api` 配下で権限がないときだけである。この 2 つは、上に書いた理由 (権限の付与をサインアウトせずに反映できるようにする、呼び出し側がステータスで分岐できるようにする) があるので決めている。未認証を見つけたときと、Server Action・`/api` 配下の外のルートハンドラーの返し方は、決めておく理由が挙がっていないので、決めない。
