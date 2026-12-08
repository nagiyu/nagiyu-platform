# nagiyu-platform にあるサービスの起動と勘所

nagiyu-platform の `services/` にあるサービスについて、サービスのスキルの代わりに使う補足。担当するサービスの節だけを、`explorer-instructions.md` と一緒にプロンプトへ貼る。記号の意味は次のとおり。

- `<W>`: そのサービスの web に割り当てたポート
- `<ROOT>`: リポジトリルート

起動の形は `explorer-instructions.md` の手順 3 を基本にし、ここでは「`.env.test` に足す環境変数」と「事前のビルド」だけを書く。足した環境変数は `.env.test` の値より優先される。

## 探索担当に渡すパスと事前のビルド

| サービス | `<web ディレクトリ>` | `<docs ディレクトリ>` | `<CI ワークフロー>` | 事前にビルドするパッケージ |
|---|---|---|---|---|

事前のビルドは `npm run build --workspace <パッケージ名>` で行う。

`next dev` は web ディレクトリの `next-env.d.ts` を書き換えることがある。コミットしない。

## 全サービス共通の勘所

- `@nagiyu/ui` の TextField と Select は素の HTML (native select、補足文は `aria-describedby`)。MUI のセレクタは効かない。
- Playwright の `fill()` は数十万文字で 30 秒のタイムアウトになる。巨大な入力は value setter と input イベントで流す。
- クリップボードを使う機能は、context の permissions で許可する。
- ロールは `x-test-user-roles` ヘッダで差し替える (対応しているサービスのみ)。
- `ERROR_EVENTS_TABLE_NAME` が無いサービスでは、500 のたびにサーバーログへ `ERROR_EVENTS_TABLE_NAME が設定されていません` が出る。害はない。
- `next dev` だけで起きる挙動がある。たとえば不正な cursor を受ける一覧 API が、`next dev` では 500 を返すが、本番ビルドでは 400 を返すことがある。API のステータスが怪しいときは、本番ビルドでも確かめてもらうよう報告に書く。
