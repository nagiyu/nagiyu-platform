# Nagiyu Platform

本リポジトリは、nagiyu の複数のリポジトリを統括する。規約と文書、道具の版の決定、CI の検査を持つ。
サービスと、サービスが乗る共通の基盤 (nagiyu/nagiyu-shared-infra) は、別のリポジトリにある。リポジトリの種類と置き場所は [リポジトリの種類と知ってよい範囲の規約](docs/platform/rules/repositories.md) を参照。

---

## フォルダ構成

```
docs/                   # ドキュメント関連
|   |
|   +-- services/       # サービスの文書の雛形
|   |
|   +-- platform/       # 共通の仕様 (specs/) と開発の規約 (rules/)
|
docs-site/              # docs/ を公開する VitePress サイト
packages/toolchain/     # 道具の版を束ねる @nagiyu/toolchain
tools/icon/             # アイコンの素材
```

開発の規約は [docs/platform/rules/](docs/platform/rules/) を参照。

共通ライブラリ (`@nagiyu/common`・`browser`・`react`・`nextjs`・`aws`・`ui`) と CDK の共通部品 (`@nagiyu/infra-common`) は、パッケージごとのリポジトリ (nagiyu/nagiyu-common ほか、nagiyu/nagiyu-infra-common) にあり、変更と publish もそちらで行う。
