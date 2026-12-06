---
sources:
  - services/auth/web/src/lib/api-error-reporting.ts
sources_hash: 1184e4e2b3a4fc6947a9bc69e5d3a1da3a4a4f9add21e8a05102b599870223af
---

# 認証 API のエラー応答

Auth の API が失敗したときに返す形と、想定外の失敗を Admin へ [ErrorEvent](../../../../platform/specs/term/error-event.md) として報告する仕組み。

## 説明

- 本文は `{ error: <日本語の文> }`。コードではなく文が `error` に入る (共通の `{ error: <コード>, message }` や Admin の形とは違う。共通の形は nagiyu/nagiyu-common の `docs/error-codes.md` にある)。補足があれば `details` を付ける
- 未ログイン・権限なしの文は共通のエラーメッセージ (`UNAUTHORIZED`・`FORBIDDEN`)、入力の不正の文は `INVALID_REQUEST_BODY`・`INVALID_REQUEST_PARAMS` と同じ

| 失敗の種類 | 状態 | `error` | `details` |
|---|---|---|---|
| 未ログイン | 401 | 認証が必要です | なし |
| 権限なし | 403 | この操作を実行する権限がありません | `Required permission: <権限>` (ユーザー API) |
| 入力の不正 (ユーザー API) | 400 | リクエストボディが不正です / リクエストパラメータが不正です | `{ field, message }` の配列 |
| 入力の不正 (課金 API) | 400 | 経路ごとの文 | なし |
| 対象がない | 404 | ユーザーが見つかりません など | なし |
| 競合 | 409 | 経路ごとの文 | なし |
| 課金が無効 | 503 | 課金は有効になっていません | なし |
| 想定外の失敗 | 500 | 経路ごとに決めた固定の文 | なし |

- 想定外の失敗は、ルートが例外を投げたときに 500 固定で返す。例外の内容は本文に出さない
- 報告の仕組み (500 以上になった例外だけを報告する、報告に失敗しても応答は変わらない) は nagiyu/nagiyu-nextjs の `docs/api-error-reporting.md` にある。Auth では `serviceId` が `auth`、題名が経路ごとの文 (`Web API: ...`)、本文が例外のメッセージ。経路が自分で返す 4xx と、503・409 は報告しない
- ルートの外 (認証ライブラリのコールバック) の失敗も、同じ報告先へ報告する ([サインインの経路](../flow/sign-in.md))。経路は[エラー通知の経路](https://github.com/nagiyu/nagiyu-admin/blob/develop/docs/specs/flow/error-notification.md)にある
