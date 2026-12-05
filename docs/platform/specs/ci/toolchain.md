---
sources:
  - packages/toolchain/package.json
  - .github/workflows/toolchain-verify.yml
  - .github/workflows/scripts/toolchain-peer-min.mjs
sources_hash: bddcf120849d1c6d39785dfc68f836df00a69fead4eb29cf2e59a7f195af6d33
---

# 道具の版のパッケージの検証

`@nagiyu/toolchain` (`packages/toolchain/`) が束ねる開発の道具が、範囲の下限と範囲内の最新の両方で組み合わせて動くかを、PR で検証する。落ちると PR が落ちる。結果は PR のコメントに書く。

`@nagiyu/toolchain` は、`peerDependencies` に道具とその版の範囲を持つだけのパッケージである。入れた側には、npm の peer の自動インストールで道具が入る。範囲の外の版を入れた側が自分で持つと、`npm install` が `ERESOLVE` で止まる。

| 道具 | 範囲 |
|---|---|
| `typescript` | `~6.0.3` |
| `eslint` | `^10.15.0` |
| `prettier` | `^3.10.1` |
| `jest` | `^30.5.2` |
| `ts-jest` | `^29.4.15` |
| `ts-node` | `^10.9.2` |
| `@types/jest` | `^30.0.0` |
| `@types/node` | `^26.6.6` |

パッケージはルートの `workspaces` に入れず、ルートの `package-lock.json` とは切り離している。

## 起点

| きっかけ | 条件 |
|---|---|
| `pull_request` | 向き先が `develop`、`master`、`integration/**`。変更が `packages/toolchain/**`、`.node-version`、下限を求めるスクリプトとそのテスト、このワークフローのいずれかにある |

同じ PR の古いコミットの run は打ち切る。Node は `.node-version` の版を使う。

## 処理

```mermaid
flowchart TD
    A["npm pack で tgz にする"] --> B["fixture を RUNNER_TEMP へコピー"]
    B --> C{"range"}
    C -->|latest| D["tgz だけを install"]
    C -->|min| E["tgz と下限の版を一緒に install"]
    D --> F["tsc / eslint / prettier / jest / ts-node"]
    E --> F
    F --> G["PR にコメントする"]
```

| ジョブ | 内容 |
|---|---|
| `script-test` | `node --test .github/workflows/scripts/tests/toolchain-peer-min.test.mjs` で、下限を求めるスクリプトのテストを通す |
| `verify` | matrix の `latest` と `min` の 2 通りで、確かめ用のプロジェクト (`packages/toolchain/tests/fixture/`) にパッケージを入れ、入った版を `npm ls --depth=1` で出してから、`tsc --noEmit`・`eslint .`・`prettier --check .`・`jest`・`ts-node scripts/run.ts` を順に動かす。片方が落ちても、もう片方は最後まで動かす |
| `report` | 2 つのジョブの結果を表にして PR にコメントする (常に動く) |

### 下限の求め方

`min` では、`node .github/workflows/scripts/toolchain-peer-min.mjs` が `peerDependencies` の各範囲の下限を `name@version` の並びで出し、tgz と一緒に `npm install` へ渡す。peer の自動インストールは範囲内の最新を選ぶので、下限は明示して入れる。

| 範囲の書き方 | 下限 |
|---|---|
| `^x.y.z`・`~x.y.z` | `x.y.z` |
| `^N` | `N.0.0` |

### 確かめ用のプロジェクト

依存を持たない小さなプロジェクトで、8 つの道具をそれぞれ 1 回ずつ使う。TS のソースを `tsc` で型検査し、`ts-jest` で動かす `jest` のテストで `@types/jest` と `@types/node` の型を使い、`ts-node` で TS のファイルを実行する。`eslint` は組み込みの規則だけで `.mjs` のファイルを検査し、`prettier` は全体の書式を確かめる。道具の範囲の外の依存は足さない。

## 失敗したとき

| 場面 | 結果 |
|---|---|
| どちらかの範囲で、道具のどれかが落ちる | その matrix のジョブが落ちる。`npm ls` の出力で、入った版を確かめる |
| 道具どうしの peer が合わず、`npm install` が止まる | その matrix のジョブが落ちる |
| 範囲を上の表にない書き方で書いた | スクリプトが失敗し、`min` が落ちる |
| `peerDependencies` が空 | スクリプトが失敗し、`min` が落ちる |

## 理由

- 束ねるのは `peerDependencies` にする。`dependencies` で束ねると、入れた側が範囲の外の版を自分で持っても止まらず、自分の版と束ねた版が入れ子で両方入り、外れたことに誰も気づけない。
- `typescript` だけ `~` で minor まで縛る。TypeScript は semver に従わず、minor の更新でも型検査の結果が変わる。ほかの道具は壊す変更を major でしか出さないので、`^` で major だけを縛る。パッチは縛らない。1 つの版に固定すると、道具のパッチを上げるたびにこのパッケージの publish を待つことになり、脆弱性の修正が遅れる。
- 範囲の両端を確かめる。最新だけを確かめると、入れた側が古い版のままのときに壊れても気づけない。
- 確かめ用のプロジェクトは、リポジトリの外へコピーしてから入れる。リポジトリの中で入れると、ルートの `node_modules` にある道具へ解決が逃げ、入れた側の状況を再現できない。
- ルートの `workspaces` に入れないのは、nagiyu-platform 自身の道具の版と、このパッケージの範囲を、別々に動かせるようにするためである。
