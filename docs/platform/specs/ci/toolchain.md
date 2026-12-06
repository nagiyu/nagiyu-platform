---
sources:
  - packages/toolchain/package.json
  - .github/workflows/toolchain-verify.yml
  - .github/workflows/scripts/toolchain-peer-min.mjs
  - .github/workflows/scripts/check-toolchain-version.mjs
  - .github/workflows/toolchain-publish.yml
sources_hash: 7832b11a825ac7f8bd4e7a9048f9bab9b9b40963ad717570e3f53d959c023fb8
---

# 道具の版のパッケージの検証と公開

`@nagiyu/toolchain` (`packages/toolchain/`) が束ねる開発の道具が、範囲の下限と範囲内の最新の両方で組み合わせて動くかと、版を上げ忘れていないかを、PR で検証する (`toolchain-verify.yml`)。落ちると PR が落ちる。結果は PR のコメントに書く。develop に入ったら、npm に出す (`toolchain-publish.yml`)。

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

パッケージはルートの `workspaces` に入れず、ルートの `package-lock.json` とは切り離している。`packages/toolchain/` には、範囲を解決した道具を記録した自分の `package-lock.json` を置く。公開のときの `npm ci` がこれを使う。

## 起点

| きっかけ | 条件 |
|---|---|
| `pull_request` (検証) | 向き先が `develop`、`master`、`integration/**`。変更が `packages/toolchain/**`、`.node-version`、下限を求めるスクリプト・版の検査のスクリプトとそれぞれのテスト、検証のワークフローのいずれかにある |
| `push` (公開) | `develop` への push。変更が `packages/toolchain/package.json`、`packages/toolchain/package-lock.json`、公開のワークフローのいずれかにある |
| `workflow_dispatch` (公開) | 手で動かす。失敗したときの出し直しに使う。`develop` 以外で動かすと、ジョブを飛ばして何も出さない |

検証は、同じ PR の古いコミットの run を打ち切る。公開は、同じ ref の run を直列にし、打ち切らない。途中で打ち切ると、publish が中途半端に終わりうるためである。検証の Node は `.node-version` の版を使う。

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
| `version-check` | 版の検査のスクリプトのテストを通し、`node .github/workflows/scripts/check-toolchain-version.mjs` で、向き先のコミット (`pull_request.base.sha`) と比べて版を上げ忘れていないかを確かめる。続けて `packages/toolchain/` で `npm ci --ignore-scripts` を動かし、lock と `package.json` が食い違っていないかを確かめる |
| `verify` | matrix の `latest` と `min` の 2 通りで、確かめ用のプロジェクト (`packages/toolchain/tests/fixture/`) にパッケージを入れ、入った版を `npm ls --depth=1` で出してから、`tsc --noEmit`・`eslint .`・`prettier --check .`・`jest`・`ts-node scripts/run.ts` を順に動かす。片方が落ちても、もう片方は最後まで動かす |
| `report` | 3 つのジョブの結果を表にして PR にコメントする (常に動く) |

### 下限の求め方

`min` では、`node .github/workflows/scripts/toolchain-peer-min.mjs` が `peerDependencies` の各範囲の下限を `name@version` の並びで出し、tgz と一緒に `npm install` へ渡す。peer の自動インストールは範囲内の最新を選ぶので、下限は明示して入れる。

| 範囲の書き方 | 下限 |
|---|---|
| `^x.y.z`・`~x.y.z` | `x.y.z` |
| `^N` | `N.0.0` |

### 版の検査

向き先と今の `packages/toolchain/package.json` を、JSON として読んで比べる。キーの順や空白だけの違いは、変更とみなさない。

| 場面 | 結果 |
|---|---|
| 向き先にファイルが無い | 初めて足す PR として通す |
| 中身が同じ | 通す |
| 中身が変わり、`version` が向き先より大きい | 通す |
| 中身が変わり、`version` が向き先と同じ | 失敗する |
| `version` が向き先より小さい | 失敗する |
| `version` を `x.y.z` か `x.y.z-プレリリース` として読めない | 失敗する |

### 確かめ用のプロジェクト

依存を持たない小さなプロジェクトで、8 つの道具をそれぞれ 1 回ずつ使う。TS のソースを `tsc` で型検査し、`ts-jest` で動かす `jest` のテストで `@types/jest` と `@types/node` の型を使い、`ts-node` で TS のファイルを実行する。`eslint` は組み込みの規則だけで `.mjs` のファイルを検査し、`prettier` は全体の書式を確かめる。道具の範囲の外の依存は足さない。

### 公開

nagiyu-workflows の再利用ワークフロー `npm-publish.yml` (v0.7.1) を、`working-directory: packages/toolchain` で呼ぶ。再利用ワークフローは、そのディレクトリで `npm ci` を動かし、`npm view` でその版が公開済みかを確かめ、未公開 (E404) のときだけ `npm publish --access public` で出す。それ以外の振る舞いは再利用ワークフローの側にある。

npm には、trusted publishing (OIDC) で出す。npm 側の `@nagiyu/toolchain` の Trusted Publisher に、リポジトリ `nagiyu/nagiyu-platform` とワークフロー `toolchain-publish.yml` を登録してある。照合は呼ぶ側のワークフローのファイル名で行うので、ファイル名を変えたら npm 側の登録も直す。

## 失敗したとき

| 場面 | 結果 |
|---|---|
| どちらかの範囲で、道具のどれかが落ちる | その matrix のジョブが落ちる。`npm ls` の出力で、入った版を確かめる |
| 道具どうしの peer が合わず、`npm install` が止まる | その matrix のジョブが落ちる |
| 範囲を上の表にない書き方で書いた | スクリプトが失敗し、`min` が落ちる |
| `peerDependencies` が空 | スクリプトが失敗し、`min` が落ちる |
| 中身を変えたのに版を上げていない | `version-check` が落ちる。`version` を上げる |
| `package.json` を変えたのに lock を作り直していない | `version-check` が落ちる。`packages/toolchain/` で `npm install --package-lock-only` を動かす |
| 公開が失敗する (`npm view` が E404 以外のエラーになる、OIDC の照合に失敗する、など) | `workflow_dispatch` で出し直す。OIDC の照合の失敗は、npm 側の Trusted Publisher の登録を確かめる |

## 理由

- 束ねるのは `peerDependencies` にする。`dependencies` で束ねると、入れた側が範囲の外の版を自分で持っても止まらず、自分の版と束ねた版が入れ子で両方入り、外れたことに誰も気づけない。
- `typescript` だけ `~` で minor まで縛る。TypeScript は semver に従わず、minor の更新でも型検査の結果が変わる。ほかの道具は壊す変更を major でしか出さないので、`^` で major だけを縛る。パッチは縛らない。1 つの版に固定すると、道具のパッチを上げるたびにこのパッケージの publish を待つことになり、脆弱性の修正が遅れる。
- 版の検査を PR で行う。このパッケージは develop に入った時点で出し、同じ版は出し直せない。版を上げ忘れたまま入ると、範囲だけが変わって npm には届かない。
- 範囲の両端を確かめる。最新だけを確かめると、入れた側が古い版のままのときに壊れても気づけない。
- 確かめ用のプロジェクトは、リポジトリの外へコピーしてから入れる。リポジトリの中で入れると、ルートの `node_modules` にある道具へ解決が逃げ、入れた側の状況を再現できない。
- `packages/toolchain/` に lock を置くのは、ほかの共通のパッケージと同じ形にし、同じ再利用ワークフローで出すためである。再利用ワークフローは、出す前に `npm ci` で入れる。lock には peer の道具も入るが、`npm ci` は数秒で終わる。
- ルートの `workspaces` に入れないのは、nagiyu-platform 自身の道具の版と、このパッケージの範囲を、別々に動かせるようにするためである。
