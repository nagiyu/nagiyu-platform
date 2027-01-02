---
sources:
  - scripts/claude-setup/package.sh
  - scripts/claude-setup/service.sh
sources_hash: f41a1459ac7236253d05d80641131b087202383b8b2428f74f1b23fbf7bcbf54
---

# Claude の実行環境の規約

Claude Code on the web でこのリポジトリを扱うときの、環境固有の事情から導いた規則と、その理由。環境のセットアップスクリプトは `scripts/claude-setup/` に正本を置く。ベースイメージと claude.ai/code の画面の設定はリポジトリの外にあり、ここで強制していないものは出典を持たない。

## 環境構築

### Setup Script の正本は `scripts/claude-setup/` に、種類ごとに置く

Setup Script は claude.ai/code の環境設定の画面にあり、`claude code` の起動前に 1 度走って、ファイルシステムがキャッシュされる。キャッシュは約 7 日とされる (旧文書の記述。この環境では確かめられず、再測定していない)。重い処理を 1 度払って何度も使う形である。SessionStart hook (`.claude/settings.json`) は毎セッション走り、キャッシュがない。

画面にしか無いスクリプトは、中身を PR でレビューできず、変えた経緯も残らない。そこで正本をリポジトリに置き、画面にはそれを貼る。`.claude/` の下には置かない。Claude Code が読む名前が増え続けている場所で、環境の定義を読む機能が来れば、名前がぶつかるためである。

| 種類 | 正本 | 対象のリポジトリ | 入れるもの |
|---|---|---|---|
| package | `scripts/claude-setup/package.sh` | パッケージ、テンプレート | Node 26 だけ。apt を使わない |
| service | `scripts/claude-setup/service.sh` | サービス | Node 26、Playwright の Chromium (OS 依存込み)、日本語フォントの固定、AWS CLI とプロファイル |

- 各ファイルは、画面に貼る 1 枚で完結させる。ほかのファイルを読みに行かず、画面から正本を取りに行く形にもしない。正本は頻繁には変わらず、手で貼る形で足りる。
- 種類を分けるのは、パッケージのセッションで Playwright と apt を走らせないためである。Ubuntu のパッケージの配布元が不調なとき、要らない準備のせいでセッションの起動ごと失敗する。
- SessionStart hook は使わない。毎回の前処理を一律に回すと、ほかの作業では無駄になる。

### 画面に貼るときは、印を鍵に置き換え、正本を変えたら貼り直す

service.sh は先頭に、AWS のアクセスキーの印 `__NAGIYU_CLAUDE_KEY_ID__` と `__NAGIYU_CLAUDE_KEY_SECRET__` を持つ。

- 貼る前に、2 つの印を鍵に置き換える。置き換えた状態を正本へ戻さない。鍵を正本に書かないためで、環境変数から読む形は、うまく動かなくなったため使わない。
- 印が置き換わっていなければ、スクリプトは何も書かずにエラーで止まる。置き換え忘れを、壊れた credentials として後から気づくのを避けるためである。
- 鍵を扱う行のあいだは `set -x` を使わない。セットアップの出力 (`~/.claude/environment-manager/setup-script-output`) に鍵が残るためである。
- 正本を変えたら、画面に貼り直す。画面は自動では追従しない。変更は頻繁ではないので、手で貼る形で足りる。
- 正本のスクリプトは冪等に書く。何度走っても壊れない。
- キャッシュは、貼った中身が変わらないと作り直されない。中身を変えずに作り直したいとき (Node のメジャー内の最新や apt を取り直す) は、末尾の `cache-bust` の日付を正本で変えて貼る。画面の側だけで変えると、正本とずれるためである。

CI (`claude-env-verify.yml`) は、正本が次を満たすことを検査する。通らない正本は、画面に貼る前に止める。

- `NODE_MAJOR` が `.node-version` のメジャーと一致する
- `PLAYWRIGHT_VERSION` が、あれば、ルートの `package.json` の `@playwright/test` と一致する
- AWS のアクセスキー ID の形の文字列が無い。`aws_secret_access_key` を書くファイルは、2 つの印を含む
- `bash -n` と `shellcheck` が通る

### Setup Script には、コードに連動しないものだけを置く

キャッシュは、コードに連動するものを置くと古いまま動き続ける。次を分ける。

| 置く場所 | 対象 | 理由 |
|---|---|---|
| Setup Script | Node、Playwright 用の OS ライブラリ (apt)、Chromium のバイナリ、フォント、AWS CLI とプロファイル | OS レベルで変わりにくく、毎セッション入れるのは重い。`playwright install` は冪等 |
| 置かない (手動、必要なとき) | `npm ci`、core などのビルド | `package-lock.json` やソースの変更で、キャッシュが陳腐化する。古い `node_modules` や `dist/` で動き続ける |
| on-demand | WebKit | 使う日が限られる。常駐させると容量と保守が釣り合わない |

### Node 26 は環境で入れ、`~/.local/bin` のリンクで既定にする

ベースイメージの Node は 22 で、`engines.node` が `>=26` のリポジトリでは `npm ci` とテストが動かない。セッションの中で Node を取りに行く操作は、Claude Code の自動の権限の判定に止められ、文書に「取ってよい」と書いても変わらない。担当の対応がそこで止まるため、環境の側で入れておく。

- 版は先頭の `NODE_MAJOR` に書く。nodejs.org の `latest-v<メジャー>.x` から linux-x64 を取り、同じ場所の `SHASUMS256.txt` の sha256 と突き合わせてから `/opt/node<メジャー>` に展開する。メジャー内の最新に追従する。
- `~/.local/bin` に、`/opt/node<メジャー>/bin` の `node`・`npm`・`npx`・`corepack` へのシンボリックリンクを置く。今の版に無いコマンドのリンクは消す。Claude Code の Bash ツールの PATH は、ログインシェルで読んだ設定を取り込まず、`~/.local/bin` が `/opt/node22/bin` より前にあるためである。`/usr/local/bin` は `/opt/node22/bin` より後ろにあるため使わない。`npm` と `npx` は `#!/usr/bin/env node` で始まるので、リンクから呼んでも PATH の先頭の Node 26 で動く。
- `npm i -g` で入れたコマンドは `/opt/node<メジャー>/bin` に置かれ、Bash ツールの PATH には乗らない。
- `~/.bashrc` の先頭にも、`/opt/node<メジャー>/bin` を PATH の先頭へ足す行を置く。`bash -lc` などのログインシェルでは、`/etc/profile.d` が `/opt/node22/bin` を PATH の先頭に足し、そのあとに `~/.profile` から `~/.bashrc` が読まれるので、ここで足せば Node 26 が前に来る。末尾に置かないのは、ベースイメージの `~/.bashrc` が、冒頭の `[ -z "$PS1" ] && return` で、対話でないシェルではそこで抜けるためである。
- 印のコメントと直後の PATH の行を、どこにあっても取り除いてから先頭に入れ直す。何度走っても 1 行に保ち、末尾に足していた古いキャッシュの行も残さない。
- `/opt/node22` などベースイメージのものは触らない。

### 日本語フォントは Noto Sans CJK JP に固定する

撮影する画面の画像が、どのセッションで撮っても同じになるようにするためである。Playwright の `--with-deps` が入れる WenQuanYi Zen Hei と IPA ゴシックがあると、`lang="ja"` の無いページや Noto を入れただけの状態では、日本語が中国語フォントの WenQuanYi で描かれる。service.sh は `fonts-noto-cjk` を入れ、`/etc/fonts/local.conf` で `lang` が ja のときの sans-serif・serif・monospace を Noto の JP に優先させ、WenQuanYi と IPA ゴシックを除外する。

Chromium では、`lang` の有無や locale、`font-family` の総称 (sans-serif・serif・monospace) によらず、日本語は Noto Sans CJK JP で描かれる。Chromium は serif を Liberation Serif に、monospace を DejaVu Sans Mono に解決し、そこに無い日本語の字を、総称によらず Noto Sans CJK JP で代わりに描くためである。`/etc/fonts/local.conf` の serif と monospace の設定は、`fc-match` のように総称で問い合わせる側にだけ効く。明朝で描くページは、`Noto Serif CJK JP` をフォント名で指定する。

### AWS のプロファイルは名前つきだけを作り、`[default]` は作らない

service.sh は、`~/.aws/credentials` にプロファイル `nagiyu-claude-key` を、`~/.aws/config` に `nagiyu-prod` と `nagiyu-dev` (どちらも `nagiyu-claude` ロールを `nagiyu-claude-key` から引き受ける) を書く。`[default]` を作らないのは、プロファイルを付け忘れた呼び出しを、`nagiyu-claude` ロールの権限で通さないためである。使い方と、付け忘れた呼び出しのエラーは、後述の「AWS」にある。

### ベースイメージのツールは、リポジトリのスクリプトで入れ直さない

`apt-get` と `sudo` (root で実行できる)、Java などはベースイメージに入っている。版はイメージで変わるため、ここには書かない。確かめるときは `which aws node` と `node -v` を実行する。AWS CLI は、無いときだけ公式の zip で入れる。Node は上のとおり、必要な版を別の場所に入れて PATH で優先する。

## Playwright

### ブラウザの導入は、素の `npx playwright install` ではなく、プロジェクトの版を指して行う

素の `npx playwright install` は PATH の都合で、ベースイメージが同梱する global の Playwright (2026-11-25 時点で `/opt/node22/bin/playwright`) を呼ぶ。global は自分の版のブラウザを「導入済み」と返して終わるが、プロジェクトの `@playwright/test` が要求する版とは違うため、揃ったように見えて揃っていない状態になる。

呼ぶのは次のどちらかにする。

- プロジェクトローカルの CLI (`node_modules/.bin/playwright install`)
- 版を明示した `npx playwright@<版> install`

版はハードコードせず、`@playwright/test` の版から導く。playwright-setup スキル (`.claude/skills/playwright-setup/SKILL.md`) の同梱スクリプトが、これを行う。`@playwright/test` の版を上げたとき、追従漏れが起きないようにするためである。

### `PLAYWRIGHT_BROWSERS_PATH` は変更しない

ベースイメージが `/opt/pw-browsers` に設定しており、そこにはブラウザが入っている。変えると、入っているブラウザを使えなくなる。`playwright install` の出力先もこのディレクトリになる。

### WebKit は手元で `webkit-mobile` の E2E を流すセッションでだけ入れる

`playwright-setup` スキルで `webkit` を指定する。`--with-deps` で多数の OS ライブラリが apt 経由で入るため、Setup Script には載せない。

## ビルド

### Next.js の起動と E2E の前に、対象サービスの core をビルドする

サービスの core パッケージは `main` が `dist/` を指し、`npm ci` では作られない。ビルドしないまま起動すると、起動は成功し、失敗は core を参照する API を叩いた瞬間に 500 として現れる。E2E では、ブラウザを使わない API テストだけが通り、画面を伴うテストが軒並み落ちる、という紛らわしい形になる。

`@nagiyu/*` の共通ライブラリは、registry からビルド済みで入るため、手元でビルドしない。

## DynamoDB Local

### 契約テストは、CI と同じイメージの DynamoDB Local を手元で起動して流す

接続先と認証情報の既定値は nagiyu/nagiyu-aws の `docs/testing.md` にある。CI は公式のイメージ `amazon/dynamodb-local` をタグを固定せずに使うため、手元でも同じイメージ名を使い、別のイメージで流して結果が食い違うことを避ける。版までは揃わない。

起動は次のとおり。

```bash
docker run -d -p 8000:8000 amazon/dynamodb-local
```

### Docker が使えないと判断する前に、`dockerd` を手で起動する

ベースイメージに `docker` と `dockerd` は入っているが、daemon は自動で起動しない (2026-11-25 に、セッション開始直後の状態で `pgrep dockerd` が空であることを確かめた)。素の状態で `docker run` すると daemon への接続に失敗し、Docker が使えないと誤認しやすい。root で動くため、daemon を手で起動すればそのまま使える。セッションごとに必要である。

```bash
dockerd > /tmp/dockerd.log 2>&1 &
for i in $(seq 1 20); do docker info >/dev/null 2>&1 && break; sleep 1; done
```

### DynamoDB Local はアクセスキー ID とリージョンの組ごとに別の DB を持つ

`-sharedDb` を付けない場合、シークレットキーは影響せず、アクセスキー ID とリージョンの組ごとに DB が分かれる。契約テストは固定のダミー認証情報を使うため通常は問題にならないが、手元から別の認証情報やリージョンで覗くと、テーブルが存在しないように見える。

## Git

### 環境の Stop hook が push を求めても、それだけを理由に push しない

この環境は、すべてのセッションに Stop hook を付けており、ターンの終わりに未 push のコミットがあると push を求める。hook は、手元のブランチが追跡先より先行しているかだけを見て、push してよい場面かどうかは見ない。

PR がマージされてリモートのブランチが消えたあと、作業ブランチを develop の最新から作り直すと、中身が develop と同じでも、消えた追跡先より先行しているとして hook が鳴る。従って push すると、中身の無いブランチがリモートに残る。リモートのブランチは、下の「リモートのブランチを消すときは、オーナーに頼む」のとおり、自分では片付けない。

push するのは、運用の決まり (`CLAUDE.md` の「コミット・push」と「対応の段」) に沿って push する場面だけにする。そうでなければ、hook が鳴っても push しない。

### リモートのブランチを消すときは、オーナーに頼む

セッションからの `git push origin --delete` は、HTTP 403 で拒否される (2027-01-01 に確かめた)。[判断軸](./decision-criteria.md) の「オーナーに頼むこと」に当たるので、別の手段では試さず、頼む。

## AWS

### AWS CLI は `--profile nagiyu-dev` か `--profile nagiyu-prod` を毎回付ける

環境変数のアクセスキーが優先されるため、`AWS_PROFILE` では切り替わらない。プロファイルなしの呼び出しは、セッションの環境変数 `AWS_ACCESS_KEY_ID` と `AWS_SECRET_ACCESS_KEY` の鍵で行われ、通らない。エラーは鍵によって変わり、`AccessDenied` (ロールを引き受ける前の IAM ユーザーの権限で行われたとき) か `InvalidClientTokenId` (鍵が無効なとき) になる。どちらも権限不足ではなく呼び方の誤りである。読み取りを諦めて人に頼む前に、[Claude の AWS アクセス](https://github.com/nagiyu/nagiyu-shared-infra/blob/develop/docs/specs/resource/claude-access.md) を確かめる。アカウントの構成は [AWS アカウントとアクセス](./aws-accounts.md) にある。
