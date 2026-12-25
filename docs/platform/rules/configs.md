---
sources:
  - package.json
  - .prettierrc
sources_hash: f819aa5ef31b1e919da55e39b87b8630d59129c887170975db2a075f5ba421be
---

# 設定ファイルの規約

共通の設定パッケージ (`@nagiyu/tsconfig`・`@nagiyu/eslint-config`・`@nagiyu/eslint-config-next`・`@nagiyu/playwright-config`)、`.prettierrc` を、各パッケージがどう使うかの規則。サービスのリポジトリがこれに従い、nagiyu-platform では `docs-site` が当たる。設定の中身は、そのファイルかパッケージを読む。

## 共通設定の継承

### 設定は共通のものを継承し、パッケージごとに書き直さない

モノレポ全体で設定を統一し、変更を 1 か所で済ませるためである。

| 共通設定 | 継承するもの |
|---|---|
| `@nagiyu/tsconfig/base.json` | core、batch、`docs-site` の `tsconfig.json` |
| `@nagiyu/tsconfig/web.json` | web の `tsconfig.json` (`base.json` を継承している) |
| `@nagiyu/eslint-config/base` | `docs-site` の `eslint.config.mjs` (core と web の設定も土台にしている) |
| `@nagiyu/eslint-config/core` | core、batch の `eslint.config.mjs` ([アーキテクチャの規約](./architecture.md)) |
| `@nagiyu/eslint-config-next` | web の `eslint.config.mjs`。`@nagiyu/eslint-config/base` の後ろに並べる。Next.js 向けの差分だけを持ち、base は含まない |
| `@nagiyu/ui/eslint` | web の `eslint.config.mjs`。MUI の直接 import の禁止で、`@nagiyu/ui` が提供する ([UI コンポーネントの規約](./ui-components.md)) |
| `@nagiyu/playwright-config` | web の `playwright.config.ts` ([E2E の規約](./e2e.md))。webServer は `playwright.config.ts` のあるディレクトリで `npm run dev` (CI では `npm run start`) を実行するので、web は自分のディレクトリにこの 2 つのスクリプトを持つ |
| `.prettierrc` (ルート) | パッケージの `.prettierrc` がなければ、全パッケージ |

例外は次のとおり。

- `docs-site` は、ルートと同じ内容の `.prettierrc` を自分でも持つ。

### 共通設定で対応できないときだけ上書きし、理由をコメントに書く

継承したうえで、必要な設定だけを上書き・追加する。理由のない上書きは、あとから不要かどうかを判断できない。

```typescript
const config = {
    ...baseConfig,
    // 特殊なモジュールのトランスフォームが必要なため
    transformIgnorePatterns: ['node_modules/(?!(some-esm-module)/)'],
};
```

### core・batch は `base.json` の基本設定の値を変えない

`target` や `moduleResolution` などの基本設定を変えたいときは、`@nagiyu/tsconfig` を変えて新しい版を公開する。パッケージごとに変えると、モノレポ全体の型チェックの前提がそろわない。同じ値を書き直しても効果はなく、基本設定の変更に追従しなくなる。上書きしてよいのは、`lib`・`declaration`・`outDir` などパッケージの形に固有のものである。

## web の TypeScript

### web の `paths` は、共通の `web.json` ではなく各パッケージに書く

`@/*` の `paths` は、web の `tsconfig.json` ごとに書く。共通側に置かない理由は 2 つある。

- Turbopack が `${configDir}` を解決できず、`@/*` が引けなくなる。
- 相対パスで共通側に置くと、継承した設定の置き場所 (`node_modules/@nagiyu/tsconfig/`) を基準に解決される。

`paths`・`include`・`exclude` は継承でマージされず、子で書くと丸ごと上書きになる。`references` は継承されず、パッケージごとに書く。`paths` に別名を足すときも、`@/*` を書き直す。共通側の `include` と `exclude` は `${configDir}` でパッケージのディレクトリを指す。

## ESLint

### lint の glob は、クォートして ESLint に解釈させる

`eslint` に glob を渡す core・batch は、`eslint 'src/**/*.ts' 'tests/**/*.ts'` のようにクォートする。`npm run` は `sh` でスクリプトを実行し、`sh` は `**` を 1 階層分にしか展開しない。クォートしないと、直下や深い階層のファイルが検査から漏れる。

## Next.js

### web の `next.config.ts` は各サービスが持ち、`transpilePackages` は手で書かず `package.json` から導く

web の `next.config.ts` は、共通の土台を import せず、各サービスが設定の中身を持つ。サービスを別のリポジトリへ移すときに、リポジトリ内の共通ファイルが妨げにならないようにするためである。同じ関数が web の数だけ重複することは受け入れる。

`transpilePackages` は、そのサービスの `package.json` の `dependencies` と `devDependencies` のうち、`@nagiyu/` で始まるものから導く。手書きの一覧は、依存の増減に追従せず食い違う。`package.json` を読めなかったときは、パスと原因を含む日本語のエラーを投げる。

`output: 'standalone'`・`outputFileTracingRoot` も各ファイルに書く。`outputFileTracingRoot` は、モノレポのルートを `__dirname` からの相対で指す (`services/*/web` は 3 段上)。standalone にモノレポのルートの `node_modules` を含めるためである。サービス固有の設定 (リダイレクトやヘッダーなど) は、同じオブジェクトに続けて書く。

### web の `next.config.ts` に `agentRules: false` と `experimental.agentUpgrade: false` を書き、`next` に `AGENTS.md` を書かせない

`next` に `AGENTS.md` を書かせないのは、エージェントが従う指示を、自分たちで決めて書いたものだけにするためである。自分たちで書く指示の置き場所は、[エージェント資産の置き場所の規約](./agent-assets.md) にある。

どのサービスも、この 2 つの設定を両方とも書く。`next` が 16.4 より前のサービスは、`experimental.agentUpgrade` がまだ無いので、16.4 以上へ上げてから両方を書く。16.4 以上の中では、版で分けない。`next` は、依存の範囲の中の更新で、`next.config.ts` に触れないまま上がるためである。

`next` 16.5 以上では、2 つの設定が既定のままだと、`next dev` は起動したときに、`next.config.ts` のあるディレクトリの `AGENTS.md` へ、それぞれ別の指示を書く。[`agentRules`](https://nextjs.org/docs/app/api-reference/config/next-config-js/agentRules) が書くのは `next` に同梱の文書を読ませる指示、[`experimental.agentUpgrade`](https://nextjs.org/docs/app/api-reference/config/next-config-js/agentUpgrade) が書くのは更新の知らせに従わせる指示である。どちらの書き込みも、起動したのがエージェントかどうかと、入っている `next` が脆弱性に当たるかどうかを問わない。片方だけを `false` にしても、もう片方が書くので、両方が要る。

[`experimental.agentFeedback`](https://nextjs.org/docs/app/api-reference/config/next-config-js/agentFeedback) は有効にしない。既定は無効なので `false` を書く必要はなく、`create-next-app` が生成した設定などで有効になっていれば、その設定を消す。有効にすると、2 つを `false` にしていても、CI の外で Next.js のテレメトリが有効なときに、`next dev` が同じ `AGENTS.md` に指示を書くためである。

`experimental.agentUpgrade: false` にすると、入っている `next` が既知の脆弱性に当たるときの、`next dev`・`next build` の知らせと、Next.js DevTools の表示も止まる。脆弱性は、各サービスのリポジトリの週次の npm チェックが `npm audit` で調べ、Issue で知らせる ([nagiyu-workflows の npm-weekly-check](https://github.com/nagiyu/nagiyu-workflows/blob/develop/docs/npm-weekly-check.md))。`next` が出す知らせに比べて、遅れることと、`next` のことだと分からない場合があることは受け入れる。

知らせを残すために `experimental.agentUpgrade` を既定のままにする案は採らない。設定では、知らせを残して `AGENTS.md` への書き込みだけを止めることができず、自分たちで決めていない指示が加わるためである。

## Jest

### Jest の設定は共通の土台を持たず、パッケージごとに `jest.config.ts` を持つ

テスト環境がパッケージごとに違い (`jsdom` と `node`)、web は Next.js 固有の設定も要るためである。カバレッジの基準は [テストの規約](./testing.md) にある。

## 標準スクリプト

### パッケージは標準のスクリプト名を定義する

CI は、パッケージが持つスクリプトの名前で、かける検査を決める。スクリプトを定義しないと、その検査はかからず、CI も赤くならない。

| スクリプト | 内容 | 持つパッケージ |
|---|---|---|
| `build` | ビルド | core、batch、web |
| `lint` | ESLint | core、batch、web |
| `format` | `prettier --write .` | 同上 |
| `format:check` | `prettier --check .` | 同上 |
| `test` | Jest | core、batch、web |
| `test:coverage` | カバレッジつきの Jest | 同上 |
| `test:contract` | 契約テスト | 契約テストを持つ core |
| `dev`・`start` | Next.js の起動 | web |
| `test:e2e` | Playwright | web |

`test:watch` や `test:e2e:ui` など、開発の補助のスクリプトは、必要なパッケージが持つ。
