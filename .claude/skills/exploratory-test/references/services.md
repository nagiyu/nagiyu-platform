# nagiyu-platform にあるサービスの起動と勘所

nagiyu-platform の `services/` にあるサービスについて、サービスのスキルの代わりに使う補足。担当するサービスの節だけを、`explorer-instructions.md` と一緒にプロンプトへ貼る。記号の意味は次のとおり。

- `<W>`: そのサービスの web に割り当てたポート
- `<F>`: 偽の AWS サーバーに割り当てたポート
- `<ROOT>`: リポジトリルート
- `<SCRIPTS>`: `.claude/skills/exploratory-test/scripts` の絶対パス

起動の形は `explorer-instructions.md` の手順 3 を基本にし、ここでは「`.env.test` に足す環境変数」と「事前のビルド」だけを書く。足した環境変数は `.env.test` の値より優先される。

## 探索担当に渡すパスと事前のビルド

| サービス | `<web ディレクトリ>` | `<docs ディレクトリ>` | `<CI ワークフロー>` | 事前にビルドするパッケージ |
|---|---|---|---|---|
| portal | `<ROOT>/services/portal/web` | `<ROOT>/docs/services/portal` | `.github/workflows/portal-verify.yml` | なし |
| auth | `<ROOT>/services/auth/web` | `<ROOT>/docs/services/auth` | `.github/workflows/auth-verify-app.yml` | `@nagiyu/auth-core` |
| admin | `<ROOT>/services/admin/web` | `<ROOT>/docs/services/admin` | `.github/workflows/admin-verify.yml` | `@nagiyu/admin-core` |

事前のビルドは `npm run build --workspace <パッケージ名>` で行う。portal は `.env.test` のまま動く。auth は `.env.test` に環境変数を足し、admin はさらに偽の DynamoDB が要る。

`next dev` は web ディレクトリの `next-env.d.ts` を書き換えることがある。コミットしない。

## 全サービス共通の勘所

- `@nagiyu/ui` の TextField と Select は素の HTML (native select、補足文は `aria-describedby`)。MUI のセレクタは効かない。
- Playwright の `fill()` は数十万文字で 30 秒のタイムアウトになる。巨大な入力は value setter と input イベントで流す。
- クリップボードを使う機能は、context の permissions で許可する。
- ロールは `x-test-user-roles` ヘッダで差し替える (対応しているサービスのみ)。
- `ERROR_EVENTS_TABLE_NAME` が無いサービスでは、500 のたびにサーバーログへ `ERROR_EVENTS_TABLE_NAME が設定されていません` が出る。害はない。
- `next dev` だけで起きる挙動がある。たとえば admin の一覧 API は、不正な cursor に `next dev` では 500 を返すが、本番ビルドでは 400 を返す。API のステータスが怪しいときは、本番ビルドでも確かめてもらうよう報告に書く。

## portal

- 環境変数も seed もモックも不要。`.env.test` が無いので、起動の形から `DOTENV_CONFIG_PATH` と `NODE_OPTIONS` の指定を外す。
- 記事の描画の不具合は CSS (MarkdownContent の sx) に集中している。はみ出しを `document.documentElement.scrollWidth` で見られる (`html` や `body` に `overflow-x: hidden` は無い)。併せて要素ごとの右端 (`getBoundingClientRect().right`) も測ると、はみ出している要素まで特定できる。閉じたドロワーの Paper は画面の外に置かれているので、測定から除く。
- dev (https://dev.nagiyu.com) は認証不要で、ローカルと見比べられる。
- 390px で問題が出なくても、320px で出ることがある。はみ出しは 320px でも測る。

## auth

- `.env.test` に足す: `USE_IN_MEMORY_DB=true`、`GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` (ダミー)、`NEXTAUTH_URL` と `AUTH_URL` (どちらも `http://localhost:<W>`)。
- ユーザーを seed する手段が無い (OAuth の signIn コールバックでしか作られない)。一覧と編集の UI は `page.route('**/api/users?*')` などでモックし、実 API は権限、検証、404 の確認に使う。
- 「Google でサインイン」は、`accounts.google.com` を route で止めれば、遷移先と `authjs.callback-url` の Set-Cookie を観察できる。`next dev` では `__Host-` や `__Secure-` 付きの Cookie がブラウザに保存されない (Secure が付かない) ので、Set-Cookie ヘッダで確かめる。
- 編集画面のチェックボックスの name は `exact: true` で指定する (`admin` が `stock-admin` にも部分一致する)。
- 課金 (Stripe) は環境変数が無いと無効で、`/plans` は「準備中です」だけになる。プランの各状態はローカルでは探索できない。
- サインアウトの実行と `/refresh` の更新は、`next dev` では CSRF の Cookie が保存されず、MissingCSRF で失敗する。ローカルでは確かめられない。

## admin (偽の DynamoDB)

`.env.test` に `USE_IN_MEMORY_DB` が無く、足してもエラー履歴の seed 手段が無い。偽の DynamoDB に向けて履歴を投入する。

1. 偽の DynamoDB を起動する: `FAKE_DDB_PORT=<F> node <SCRIPTS>/fake-aws/admin-fake-ddb.js` (`setsid` で起動し、グループ ID を控える)
2. 履歴を投入する: `FAKE_DDB_URL=http://127.0.0.1:<F> node <SCRIPTS>/fake-aws/admin-seed.js`。既定は mapper が受け付ける値だけ (source は `application`)。範囲外の severity を 1 件入れて不正データの挙動を見るときは、`SEED_INVALID=1` を付ける。範囲外の値が 1 件でもあると、一覧 API は全件 500 になる
3. web を、`.env.test` に次を足して起動する。

    ```
    AWS_ENDPOINT_URL_DYNAMODB=http://127.0.0.1:<F>
    AWS_REGION=us-east-1
    AWS_ACCESS_KEY_ID=fake
    AWS_SECRET_ACCESS_KEY=fake
    ERROR_EVENTS_TABLE_NAME=errors-local
    DYNAMODB_TABLE_NAME=admin-local
    APP_URL=http://localhost:<W>
    NEXTAUTH_URL=http://localhost:<W>
    NEXT_PUBLIC_AUTH_URL=http://localhost:3001
    VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY=ダミーの鍵の組 (自分で生成する)
    ```

- 偽の DynamoDB は GetItem に対応していて、詳細ページと詳細 API も動く。`POST /__reset` で全テーブルを空にできる (入れ直すときに使う)。
- キー: PK=`ERROR_EVENT#<サービス>`、SK と GSI1SK=`OCCURRED#<iso>#<id>`、GSI1PK=`ERROR_EVENT_ALL`、GSI 名 `AllByOccurredAt`。
- ロールは `x-test-user-roles` でサーバーとクライアントのセッションの両方に効く。空のロールは表現できず、既定の admin に戻る。
- Push は headless の chromium では使えない。`PushManager.prototype.subscribe` を `addInitScript` でモックする。
- 一覧 API が 500 を返すと、同じ errors テーブルへ `serviceId=admin` の事象が書かれ、一覧の件数が変わる。比較の前に `POST /__reset` で消して、seed を入れ直す。
- 偽の DynamoDB の `/__log` で、GetItem と Query のキーを見られる。
