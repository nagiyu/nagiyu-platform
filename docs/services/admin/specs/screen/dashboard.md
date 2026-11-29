---
sources:
  - services/admin/web/src/app/page.tsx
  - services/admin/web/src/app/(protected)/dashboard/page.tsx
  - services/admin/web/src/lib/dashboard/user-info.ts
  - services/admin/web/src/components/dashboard/DashboardRoleCards.tsx
  - services/admin/web/src/components/notify/NotifyButton.tsx
  - services/admin/web/src/app/layout.tsx
  - services/admin/web/src/middleware.ts
  - libs/react/src/hooks/usePushSubscription.ts
sources_hash: 23eaf627723293f724d92f99815f3262fc7eefd983bfe5ed6ab1b1bf56c99025
---

# ダッシュボード画面

ログインしている利用者の情報を見て、通知の有効化・無効化とエラー履歴への入口を使う、Admin の最初の画面。

## 入口

- パスは `/dashboard`。`/` を開くと、ここへリダイレクトする
- ヘッダーの「Admin」(ホームに戻るリンク) から来る
- 未ログインのときは、ミドルウェアが Auth サービスのサインイン画面 (`/signin`) へリダイレクトし、ログイン後に戻る ([認証ミドルウェア](../../../../platform/specs/lib/nextjs/auth-middleware.md))。ログインしていても `users:read` がなければ、[権限なし画面](./forbidden.md) (`/forbidden`) へリダイレクトする。`SKIP_AUTH_CHECK` が `true` のときは、どちらもリダイレクトしない。ミドルウェアを通ったあとにセッションが取れなかったときも、画面自身が `/signin` へリダイレクトする (戻り先は付かない)。サインイン画面の場所の環境変数 (`NEXT_PUBLIC_AUTH_URL`、`NEXTAUTH_URL`) がどちらもなければ、相対の `/signin` へ移る

## 表示の条件

- `users:read` を持つ利用者 (`admin` と `user-manager`) だけが開ける
- カードは権限で出し分ける。判定は[ロールと権限](../../../../platform/specs/lib/common/roles-and-permissions.md)に従う ([権限とロール](../term/permission.md))
    - 「通知設定」は `notifications:write` を持つときだけ
    - 「エラー履歴」は `errors:read` を持つときだけ

## 表示するもの

| カード | 内容 | 出る条件 |
|---|---|---|
| ユーザー情報 | 名前 (Auth 側に名前がなく空のときは「未設定」)、メールアドレス、持っているロールの名前の札 ([ロールと権限の定義](../../../../platform/specs/lib/common/roles-and-permissions.md))。定義にないロール ID は ID のまま出す | 常に |
| 認証ステータス | 「✓ Auth サービスとの SSO 連携が正常に動作しています」(固定の文言で、実際の状態は確かめていない) と、「JWT の有効期限: YYYY/MM/DD HH:mm」(JST、秒なし)。期限はセッションの有効期限で、Auth.js がセッションを読むたびに再署名する JWT の期限と同じ値 | 常に |
| 通知設定 | このブラウザの通知の状態に応じた文とボタン (下の「状態」)。購読していないあいだは「通知を有効にする」、購読しているあいだは「このブラウザで通知は有効です」の文と「通知を無効にする」 | `notifications:write` |
| エラー履歴 | 説明と、「エラー履歴を表示」のリンク | `errors:read` |

- ヘッダーは「Admin」のタイトル (押すと `/` へ移り、ダッシュボードに戻る) とアカウントメニュー (ログアウト)。作りは[SessionHeader](../../../../platform/specs/lib/ui/session-header.md)にある。フッターはバージョン (環境変数 `APP_VERSION`、なければ `1.0.0`)、プライバシーポリシー、利用規約 ([Footer](../../../../platform/specs/lib/ui/footer.md))

## 状態

- 通知設定カードは、このブラウザに購読があるかで出し分ける。判定はブラウザの Push 購読を読んで行う ([Push 購読の React 部品](../../../../platform/specs/lib/react/push-subscription.md))

| 状態 | 文 | ボタン |
|---|---|---|
| 判定中 | なし | 「通知を有効にする」(押せない) |
| 購読していない | なし | 「通知を有効にする」 |
| 購読している | 「このブラウザで通知は有効です」 | 「通知を無効にする」 |

- 判定が終わると、ブラウザが Push に対応していなくても「通知を有効にする」は押せる。押すとエラーを出す
- 「通知を有効にする」「通知を無効にする」を押している間は、ボタンに読み込みの表示を出す
- 結果は、ボタンの下に出す
    - 有効化の成功は「通知を有効化しました」(成功の表示)。ボタンは「通知を無効にする」に変わる
    - 無効化の成功は「通知を無効化しました」(成功の表示)。ボタンは「通知を有効にする」に戻る
    - 無効化の失敗は「通知の無効化に失敗しました」(エラーの表示)。原因 (サーバーの削除が失敗した、ネットワークが切れたなど) によらず同じ文言で、ボタンは「通知を無効にする」のまま
    - 失敗は、エラーの表示。文言は、購読の手続きが投げたエラーのメッセージをそのまま出す ([Web Push (ブラウザ側)](../../../../platform/specs/lib/browser/web-push.md)の失敗したとき)。ブラウザが対応していないなら「このブラウザはプッシュ通知に対応していません」、拒否されたなら「通知が拒否されました。ブラウザ設定から通知を許可してください」、公開鍵の取得が失敗したなら「VAPID公開鍵の取得に失敗しました」、登録 API の失敗なら「サブスクリプションの登録に失敗しました」など。`Error` でない値が投げられても、hook が `Error` に包んで投げ直す ([Push 購読の React 部品](../../../../platform/specs/lib/react/push-subscription.md))ので、その値の文字列がそのまま出る。画面の既定の文言「通知設定中にエラーが発生しました」は出ない
- 押すたびに、前の結果は消える

## 操作

| 操作 | 結果 |
|---|---|
| 通知を有効にする | ブラウザの許可を求め、Service Worker (`/sw-push.js`) を登録し、公開鍵の取得と購読の登録に [Push 購読 API](../api/notify.md) を使う。流れは[Push 購読の経路](../flow/push-subscription.md) |
| 通知を無効にする | ブラウザの購読があれば、その `endpoint` で [Push 購読 API](../api/notify.md) の購読の削除を先に呼び、成功したらブラウザ側の購読を取り消す。購読がなければ API は呼ばず、ブラウザ側の取り消しだけ行う。流れは[Push 購読の経路](../flow/push-subscription.md) |
| エラー履歴を表示 | [エラー履歴一覧画面](./errors.md) (`/errors`) を開く |

## 画面の見た目

### 通常表示

`admin` ロール。ユーザー情報、認証ステータス、通知設定、エラー履歴の 4 つのカードが出る。

| スマホ | PC |
|---|---|
| ![ダッシュボード画面 通常表示 (スマホ)](../../../../images/specs/admin/screen/dashboard-default-mobile.png) | ![ダッシュボード画面 通常表示 (PC)](../../../../images/specs/admin/screen/dashboard-default-desktop.png) |

### 通知・履歴の権限がないロール (`user-manager`)

ユーザー情報と認証ステータスだけが出る。

| スマホ | PC |
|---|---|
| ![ダッシュボード画面 通知・履歴の権限がないロール (`user-manager`) (スマホ)](../../../../images/specs/admin/screen/dashboard-no-permission-mobile.png) | ![ダッシュボード画面 通知・履歴の権限がないロール (`user-manager`) (PC)](../../../../images/specs/admin/screen/dashboard-no-permission-desktop.png) |

### 通知を有効にできたとき

「通知を有効化しました」を緑で出し、「このブラウザで通知は有効です」の文と「通知を無効にする」ボタンに変わる。

| スマホ | PC |
|---|---|
| ![ダッシュボード画面 通知を有効にできたとき (スマホ)](../../../../images/specs/admin/screen/dashboard-notify-enabled-mobile.png) | ![ダッシュボード画面 通知を有効にできたとき (PC)](../../../../images/specs/admin/screen/dashboard-notify-enabled-desktop.png) |

### ブラウザで通知を拒否したとき

拒否された旨のエラーを出す。

| スマホ | PC |
|---|---|
| ![ダッシュボード画面 ブラウザで通知を拒否したとき (スマホ)](../../../../images/specs/admin/screen/dashboard-notify-denied-mobile.png) | ![ダッシュボード画面 ブラウザで通知を拒否したとき (PC)](../../../../images/specs/admin/screen/dashboard-notify-denied-desktop.png) |

### ブラウザが Push に対応していないとき

対応していない旨のエラーを出す。

| スマホ | PC |
|---|---|
| ![ダッシュボード画面 ブラウザが Push に対応していないとき (スマホ)](../../../../images/specs/admin/screen/dashboard-notify-unsupported-mobile.png) | ![ダッシュボード画面 ブラウザが Push に対応していないとき (PC)](../../../../images/specs/admin/screen/dashboard-notify-unsupported-desktop.png) |

### 購読の登録 API が失敗したとき

「サブスクリプションの登録に失敗しました」を出す。

| スマホ | PC |
|---|---|
| ![ダッシュボード画面 購読の登録 API が失敗したとき (スマホ)](../../../../images/specs/admin/screen/dashboard-notify-failed-mobile.png) | ![ダッシュボード画面 購読の登録 API が失敗したとき (PC)](../../../../images/specs/admin/screen/dashboard-notify-failed-desktop.png) |

### 通知を無効にできたとき

「通知を無効化しました」を緑で出し、ボタンは「通知を有効にする」に戻る。

| スマホ | PC |
|---|---|
| ![ダッシュボード画面 通知を無効にできたとき (スマホ)](../../../../images/specs/admin/screen/dashboard-notify-disabled-mobile.png) | ![ダッシュボード画面 通知を無効にできたとき (PC)](../../../../images/specs/admin/screen/dashboard-notify-disabled-desktop.png) |

## つながり

```mermaid
flowchart TD
    R["/ (リダイレクト)"] --> S[ダッシュボード画面]
    H[ヘッダーの Admin] --> S
    S -->|公開鍵・購読の登録・削除| A1[Push 購読 API]
    S -->|エラー履歴を表示| S2[エラー履歴一覧画面]
    S -->|ログイン状態| A2[システム系の API]
```
