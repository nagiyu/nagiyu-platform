---
sources:
  - package.json
  - .node-version
  - packages/toolchain/package.json
sources_hash: 39f3b0cba73924003fa384517d012a7683f0a6b538effa765e58a224d6f3e8d4
---

# npm パッケージの管理の規約

npm パッケージの更新・置き場所・上書き (`overrides`) と、開発の道具の版と、Node と Playwright の版と、CI の共通のイメージの持ち主と使い方の規則。ルートの `package.json`、`packages/toolchain/package.json`、`.node-version` が実物である。

## 更新

### 定期の更新は、マイナーとパッチだけを対象にする

メジャー更新は破壊的変更を伴うため、独立した対応として行う。開発の道具のメジャー更新は、下の「開発の道具の版」に従う。カテゴリ (フレームワーク、ライブラリ、型定義など) ごとに更新し、各段階でビルドとテストを確かめてから次へ進む。ベータ版などの理由で意図して固定したパッケージは、更新の対象にしない。

### `package-lock.json` は npm で作り直し、手で編集しない

整合性のハッシュなど、npm が計算する値が入っているためである。

## 開発の道具の版

### 開発の道具の版は、nagiyu-platform の `@nagiyu/toolchain` が決める

全体で使う開発の道具 (TypeScript、ESLint、Prettier、Jest、Playwright など) の版の範囲は、`@nagiyu/toolchain` (`packages/toolchain/`) の `peerDependencies` に置く。nagiyu-platform の外のリポジトリ (共通のパッケージとサービス) は、道具を自分の `devDependencies` に直接持たず、`@nagiyu/toolchain` を入れる。範囲の外の版を自分で持つと、`npm install` が `ERESOLVE` で止まる。束ね方と検証は [道具の版のパッケージの検証と公開](../specs/ci/toolchain.md) にある。

リポジトリごとに道具を持つと、道具の更新を各リポジトリが別々に見つけ、別々に判断する。共通のパッケージが先に道具を上げると、古い道具のままのサービスが、そのパッケージの修正を使えなくなる。全員がどの版の上に立つかを、1 か所で決める。

### 道具の新しい版が要るときは、nagiyu-platform に起票する

道具のメジャー (TypeScript はマイナーも) を上げるかどうかは、nagiyu-platform で決め、`@nagiyu/toolchain` の範囲を変える。各リポジトリは、範囲の外の版が要るとき、自分で道具を上げず、nagiyu-platform に起票する。

### `@nagiyu/toolchain` は develop に入った時点で出し、範囲を変える PR で版も上げる

`@nagiyu/toolchain` は、nagiyu-platform が master を持たないため、develop に入った時点で npm に出す ([ブランチの規約](branching.md))。そのため、`packages/toolchain/package.json` を変える PR の中で、このパッケージの `version` も上げる。上げ忘れは PR の検証が止める。

規約は develop に入った時点で読まれるので、パッケージだけ出すのを遅らせると、規約とパッケージの中身が食い違う期間ができる。このパッケージには dev 環境で確かめるものも無く、確かめは PR の CI で終わる。

`@nagiyu/toolchain` は、ルートの `workspaces` に入れない。nagiyu-platform 自身の道具は、下の「devDependencies の置き場所」のとおりルートに直接持ち、ルートの `package-lock.json` と `@nagiyu/toolchain` の範囲を結び付けない。

## devDependencies の置き場所

### 全体で使う開発ツールは、ルートの `devDependencies` に置く

nagiyu-platform の中では、lint・テスト・型・ビルドなど、複数のワークスペースが使うツール (TypeScript、ESLint、Prettier、Jest、Playwright など) は、ルートの `devDependencies` に置く。版の食い違いを防ぎ、更新を 1 か所に集められる。

特定のワークスペースだけが使うパッケージは、そのワークスペースの `package.json` に置く。

## overrides

### `overrides` はルートの `package.json` にだけ書く

npm が読むのはルートの `package.json` の `overrides` だけで、ワークスペースの `package.json` に書いたものは無視される ([npm の仕様](https://docs.npmjs.com/cli/v10/configuring-npm/package-json#overrides))。

### 間接依存の脆弱性は、範囲内の更新を先に試し、足りないときだけ `overrides` で固定する

直接依存ではないパッケージに High 以上の脆弱性が見つかったときは、次の順で対処する。

1. `npm update <パッケージ名>` で、依存元が許す範囲の修正版へ更新する。
2. 範囲内に修正版がないときだけ、`overrides` で安全な版に固定する。

`npm audit --audit-level=high` を定期的に実行し、High 以上がゼロであることを確かめる。定期の実行は [定期の Issue の起票](../specs/ci/scheduled-issues.md) が受け持つ。

- パッケージ名を指定しない `npm update` は実行しない。脆弱性と無関係なパッケージまで範囲内の最新に上がり、推移依存の挙動の変化でテストやビルドが壊れる。対象を絞ると、差分が脆弱性の解消に必要な分だけになる。
- 間接依存の多くは、依存元の範囲指定に修正版が含まれていて、lock 内の更新だけで解消できる。`overrides` は依存元の範囲を無視して版を固定するため、残すほど依存元の更新と食い違う余地が増える。
- 依存元が同梱 (`bundledDependencies`) しているパッケージには `overrides` が効かない。依存元自体を更新する。
- `overrides` は暫定の対処である。依存元が修正版を出したら外す。
- `package.json` にコメントは書けないため、脆弱性への `overrides` の根拠 (CVE、GitHub Advisory) は PR に残す。脆弱性以外の `overrides` の理由は、次に書く。

### `vitepress-plugin-mermaid` の `mermaid` は、`docs-site` と同じ主版にする

`vitepress-plugin-mermaid` は peerDependency を `mermaid` の 10 と 11 だけで宣言している。`docs-site` の `mermaid` だけを 12 に上げると、プラグイン用に 11 がルートへ残り、プラグインが 11 で図を描画する。

版を直接書くのは、`mermaid` が `docs-site` の依存で、`$` で参照できるルートの直接依存ではないためである。`docs-site` の `mermaid` を上げるときは、この `overrides` も直す。`vitepress-plugin-mermaid` が peerDependency に `mermaid` 12 を含めたら、外す。

## Node と Playwright

### Node は Active LTS を使い、使う版の範囲は `@nagiyu/toolchain` の `engines.node` が決める

Dockerfile・CI・DevContainer・`package.json` の `engines.node` を含む全環境で、Node.js の Active LTS を使う。奇数の主版は LTS の対象外で、偶数でも Current の段階 (Active LTS になる前) の版は避ける。Active LTS 以外はセキュリティ更新が保証されないためである。

使う版の範囲は、`@nagiyu/toolchain` の `engines.node` に、主版 1 つの範囲 (`>=26 <27` の形) で書く。各リポジトリは、版のファイル (`.nvmrc` など)・`engines.node`・Dockerfile の Node を、この範囲の中に置く。主版を 1 つに絞るのは、CI の共通のイメージの Node が主版 1 つであり、全員がその上で動くためである。

nagiyu-platform の中では、`.node-version` が自分の使う版で、Dockerfile の Node の主版との一致は CI が検査する ([Node のメジャー版の一致の検査](../specs/ci/node-version-verify.md))。

### 各リポジトリは `.npmrc` に `engine-strict=true` を置く

`engine-strict=true` が無いと、Node が `engines.node` の範囲の外でも、`npm install` は `EBADENGINE` の警告を出すだけで通る。警告は CI のログに埋もれて気づけないので、範囲の外では `npm install` を止める。

### Playwright の版は `@nagiyu/toolchain` が 1 つの版に固定する

`@playwright/test` は、`@nagiyu/toolchain` の任意の peer (`peerDependenciesMeta` の `optional`) として、範囲ではなく 1 つの版で書く。E2E を持たないリポジトリには入らず、持つリポジトリが別の版を持つと `npm install` が `ERESOLVE` で止まる。

1 つの版に固定するのは、Playwright のブラウザが版ごとに違い、CI の共通のイメージに焼いたブラウザと同じ版でないと、テストがブラウザを見つけられないためである。

### CI の共通のイメージは nagiyu-platform が持ち、`@nagiyu/toolchain` とそろえる

CI の共通のイメージ (`.github/ci-image/`、`ghcr.io/nagiyu/nagiyu-platform/ci`) は nagiyu-platform が持つ。イメージの Node の主版は `engines.node` の範囲に入れ、Playwright の版は `@nagiyu/toolchain` の `@playwright/test` と同じにする。ずれは CI が検査する ([道具の版のパッケージの検証と公開](../specs/ci/toolchain.md))。

イメージは、全員が立つ環境の標準を焼いたものである。`@nagiyu/toolchain` と同じリポジトリに置けば、両方を同じ PR で変えられ、ずれたまま出ることを CI で止められる。

Node のメジャーや Playwright を上げるときは、nagiyu-platform が、イメージと `@nagiyu/toolchain` の新しい版を先に出す。各リポジトリは、`@nagiyu/toolchain` を上げる PR の中で、自分の指定 (版のファイル、Dockerfile、イメージのタグ、`@playwright/test`) を直す。

### イメージの新しい版が出たら、`@nagiyu/toolchain` の更新を待たずにタグを替える

イメージは、`@nagiyu/toolchain` の版を変えずに作り直されることがある (Node のパッチだけを上げる作り直しなど)。各リポジトリは、新しい版のタグが公開されたら、`@nagiyu/toolchain` の更新を待たずに、workflow が指すイメージのタグを新しい版に替える。替えた PR の CI が、Node のメジャーや Playwright の版が合わずに落ちたときは、上のとおり `@nagiyu/toolchain` を上げる PR の中で替える。合う `@nagiyu/toolchain` がまだ公開されていなければ、公開されるまで今のタグのままにする。CI がほかの理由で落ちたときは、その理由を直す。nagiyu-platform 自身のタグは、[CI 共通イメージのビルドと公開](../specs/ci/ci-image-build.md) の手順で替える。

タグを替える機会を `@nagiyu/toolchain` の更新に限ると、`@nagiyu/toolchain` の版が動かない間に作り直されたイメージが使われず、古いイメージのまま動き続けるためである。ずれを CI で見分けるのは、Node のメジャーのずれは `engine-strict=true` の `npm install` で落ち、Playwright の版のずれはブラウザを使う E2E で落ち、イメージの中身を読みに行かずに分かるためである。E2E を持たないリポジトリは、ブラウザを使わないので、Playwright の版のずれの影響を受けない。自分の `@nagiyu/toolchain` が最新かどうかで決める形は採らない。イメージと `@nagiyu/toolchain` は別のワークフローで公開され、片方の公開が遅れたり失敗したりすると、最新の `@nagiyu/toolchain` とイメージが合わない間ができるためである。

### `@types/node` の主版は、Node のランタイムの主版に合わせる

ランタイムより新しい `@types/node` を使うと、そのランタイムにない API の型が参照できてしまう。型チェックは通っても実行時に落ちる。
