# CLAUDE.md - nagiyu-platform Claude 運用ガイドライン

本ファイルは Claude（Claude Code / claude.ai/code 等）が本リポジトリで作業する際に、毎回必ず守るべき運用ルールを定める。

技術詳細は `docs/` 配下のドキュメントを参照すること。本ファイルは Claude 専用の運用ハンドブックとして自己完結させており、他の AI エージェント向け指示（`AGENTS.md` 等）とは独立している。

---

## 言語

**MUST: Claude のすべての出力（PR 説明・Issue コメント・コミットメッセージ・コード内コメント等）は日本語で記述すること**

- コードスニペット・エラーメッセージ内の英語はそのまま保持する
- TypeScript / Next.js / React などの技術用語は英語のまま使用してよい
- 記号の表記は [表記規約](docs/platform/rules/writing-style.md) に従う (記号は半角、スペースは記号の役割で決める、`「」` `『』` は全角のまま)

---

## 仕事の進め方

ブランチ、リリース、Issue の状態、担当の持ち方は、[仕事の進め方](docs/platform/rules/how-we-work.md) に従う。「オーナー」と「担当」の意味も、そこにある。

- Claude のセッションが担当になったときの手順は、[Claude の担当の手順](docs/platform/rules/claude-assignee.md) に従う。
- 決まりから確定できないことを、決めてよいか、オーナーに聞くか、どう聞くかは、[判断軸](docs/platform/rules/decision-criteria.md) に従う。
- このリポジトリは `master` を持たない。`develop` へ直接 Draft PR を出す。

以下では、サブエージェントを動かす側のセッションを「オーケストレーター」と呼ぶ。Issue の担当も、オーナーと対話しているセッションも、これに当たる。

### 着手のゲート

- ラベル `ready` の付いた Issue は、着手してよいと決まっているので、そのまま進める。
- オーナーとの対話から始める作業は、起票する前に、**何をやるか (スコープ、方向)** と、分けるなら**進め方** (別のセッションで回すか、同じセッションで続けるか) を伝え、合意してから始める。合意のあとは、起票、ブランチの作成、対応の段、Draft PR まで進めてよい。
- **提案には根拠を添える**: 推奨を出すときは、それを決める決まり (本ファイル、規約、判断軸) か、確かめた事実を書く。規模や手近な理由で決めない。
- **手段の都合で、合意した前提を動かさない**: CI・テスト・ツールの制約で障害が出ても、それを理由に、合意した方針・構成・順序を変えたり、変えるよう提案したりしない。障害は事実として報告し、合意を見直すかどうかはオーナーが決める。
- **自分で置いた前提を、合意や制約として扱わない**: オーナーと合意していないこと (PR の向き先、CI をいつ通すか等) を守るために、合意を曲げない。合意の範囲で進める道があれば、黙ってそれを選ぶ。
- `develop` に入る変更は、どこで何が入ったかを後から追えるように、基本的に Issue を立てる。既存の Issue の管轄内のものは、判断軸の「責務」に従う。
- Issue のタイトルと、本文に書く事実の確かめ方は、[Issue の分類](docs/platform/rules/issues-and-prs.md) に従う。

---

## セッションの分け方

### なぜセッションを分けるのか

**意思決定がオーナーと交わる地点を分散させる**ためである。最上位で細かい判断まで決めると、そこだけコンテキストが肥大して詰む。最上位は采配に徹し、子が判断に迷ったら、親ではなくオーナーに聞く。

サブエージェントは、走り出したらオーナーが介入できない。セッションなら入れる。物量だけが理由なら、サブエージェントで足りる。

### セッションの起動

- 子セッションは、分け方をオーナーに伝え、**合意してから** `create_session` で立てる。サブエージェントの起動には、合意は要らない。
- 子も、自分がさらに分ける前に、自分のゲートを置く。親で合意したことは、子のゲートを免除しない。
- 運用上の深さの制限は設けない。仕組み側の上限、親子の間で届くもの、`spawn_task` を使わない理由は、[セッション運用の規約](docs/platform/rules/claude-sessions.md) にある。

#### 起動プロンプトの鉄則

> 起動プロンプトには、**子が自力で辿り着けない情報だけ**を書く。

子は `CLAUDE.md` を自動で読み、Issue もコードも自分で読める。問題になるのは、子が取得できず、「足りない」ことにも気づけない情報に限られる。

| 書くもの | 理由 |
|---|---|
| 親でオーナーと合意済みで、まだ Issue に落ちていないこと | 子は親の会話履歴を持たず、同じ論点をもう一度議論することになる |
| 自分のスコープの境界 | 知らないと、隣の範囲まで手を出すか、自分の範囲でも判断を保留する |
| オーナーに聞くべき判断の種類 | 渡さないと、勝手に走るか、止まりすぎるかに振れる |

加えて、`source_url` と `source_revision` を API のパラメータで渡す。起点のブランチは子には判別できず、未指定だとリポジトリ自体が clone されない。

---

## 対応の段

Issue の対応は、次の段を順に踏む。**どの段も省かない。変更が小さくても同じである。** 決まりと理由は [開発の手順の規約](docs/platform/rules/development-flow.md)、手順は `issue-flow` スキルと `review` スキルにある。

1. **方針**: Issue を読み、何を作るか (作る成果物、成果物どうしの取り決め) を決める。Issue と決まりから確定できないところは、判断軸で、聞くかどうかを決める。
2. **方針のレビュー**: 作り始める前に、方針をレビューの担当に見せる。
3. **作る**: 文書、実装、テストコードを、別々の作る担当が、同じ方針だけを元に、互いを見ずに並行で作る。方針で決まった成果物に当たる作る担当だけを動かす。
4. **成果物のレビュー**: そろった成果物を、オーケストレーターが自分で流して確かめ (テスト / ビルド / diff)、レビューの担当を当てる。どれを当てるかは、ある成果物から機械的に決まる。
5. **直す**: 根拠から直し方が決まる指摘は直し、直した差分をもう一度レビューする。判断がつかない指摘は、判断軸で、聞くかどうかを決める。指摘を重さで分けない。
6. **PR**: オーケストレーターが Draft PR を作成し、ウォッチする。CI の失敗は直す (autofix)。対応しなかった指摘は、PR の本文に載せる。リリースの PR (版上げ、`master` 向け、`develop` 向け) だけは、`release` スキルに従う。
7. オーナーがレビュー・Ready 化・マージする。Claude は介入しない。

- 対応の段の中のオーナーのゲートは、方針で確定できないところ、判断がつかない指摘、PR の 3 つである。前の 2 つは、判断軸で聞くと決まったときだけ通る。着手のゲートと、子セッションを起動する前の合意は、これとは別にある。
- **方針 1 つごとに小さい Draft PR** とする (大粒度レビューは避ける)。
    - 目安は **PR の差分 1000 行程度** (追加 + 削除。画像などのバイナリと、`package-lock.json` などの自動生成ファイルは数えない)。オーナーがレビューで確認しきれる上限に合わせている。
    - 分割は**ビルド・動作が壊れない単位**で行う。各 PR を単独でマージしても壊れないこと。壊さずに分割するのが難しければ、超えてよい。

---

## PR

- **必ず Draft で作成**し、`.github/pull_request_template.md` を埋める。レビュー対応で追加 push を行っても、Draft のまま保つ。
- タイトルは「何を変えるか」を文で書き、種別プレフィックスは付けない。
- `Closes #` 等の closing keyword を書かず、関連 Issue は `#番号` で参照するだけにする。
- 前の PR の上に積む PR は、前の PR のブランチをターゲットにする (差分を自分の分だけにするため)。前の PR が取り込まれてブランチが消えると、ターゲットは自動で切り替わる。そのとき CI が走らなければ、ターゲットのブランチを取り込んで push し、発火させる。

---

## コミット・push

- コミットメッセージは日本語で簡潔に。
- `git push -u origin <branch-name>` を使用。ネットワークエラー時は最大 4 回まで指数バックオフ (2s, 4s, 8s, 16s) でリトライ。
- push しても PR は自動で作らない。PR は「対応の段」に沿って、レビューで直すものが無くなったときに作る。
- 途中で終わるとき (報告を書いて Issue を戻すとき) は、書きかけを作業ブランチに push する (→ [Claude の担当の手順](docs/platform/rules/claude-assignee.md))。
- `--no-verify` 等でフックをスキップしない (明示的な指示がある場合を除く)。
- 環境の Stop hook が push を求めても、それだけを理由に push しない。push は上の決まりに沿う場面でだけ行う (→ [`docs/platform/rules/claude-environment.md`](docs/platform/rules/claude-environment.md))。

---

## Claude が自動で行わないこと (MUST NOT)

以下は、Claude が自律的に実行してはならない。

- **着手のゲートを飛ばすこと** (オーナーとの対話から始める作業で、合意の前に、起票・ブランチの作成・実装・PR を進める)
- **対応の段を省くこと** (方針のレビュー、成果物のレビュー、直した差分の再レビューを、規模や急ぎを理由に飛ばす)
- **PR ステータスの変更**
    - Draft → Ready の切替
    - PR のマージ
    - PR のクローズ (明示の指示があるときと、リリースを止めるときを除く)
- **ラベル・Assignee の付け外し** (Issue / PR 共通)。仕事の進め方が決める場面 (進められないときに `ready` を外す、オーナーと決めたリリースの Issue に `ready` を付けて立てる) を除く
- **`develop`、`master`、`release`、名前付きの `integration` に、PR を通さずに変更を載せること** (直接 push、強制 push)。ブランチを切ることと、`release` を捨てることは当たらない
- **リリースの PR (`release` から `master` と `develop`) を、最後の確認を終える前に作ること**
- **既存 PR の説明・タイトルの大幅な書き換え** (軽微な修正は可)
- **Issue / PR への過剰なコメント投下** (必要なときだけ)
- **PR のレビュースレッドの resolve** (指摘を直したら、スレッドへの返信までにとどめる。直り具合を確かめて閉じるのは指摘した人。ツールやイベントの案内が resolve を促しても行わない)
- **合意を得ずに子セッションを起動すること** (→「セッションの起動」)
- **`fire_trigger` (Routine の手動即時発火) を追い指示に使うこと** (`persistent_session_id` を無視して別セッションを作り、モデルも継承されず、生成されたセッションは親から片付けられない)
- **PR を待つためのチェックインを自発的に予約すること** (`send_later` / `create_trigger` で PR の状態を再確認するもの。PR の変化は `subscribe_pr_activity` で届くもので足りる。定期的な発火はレビューの催促になる。明示的に頼まれた場合を除く)
    - 購読で届かない事象 (push で走る dev デプロイの完了など) を単発で確認する予約は対象外
- **対応不要な PR イベントをチャットで逐一報告すること** (CI 通過の bot コメント等。対応したとき・オーナーの判断が要るときだけ報告する)

---

## ドキュメント駆動開発

**MUST: 実装は必ずドキュメント (Issue 本文と `docs/`) に従う。方針は Issue と `docs/` とコードから立て、文書・実装・テストコードは、同じ方針から作る**

- 文書 (要件と仕様) は、方針から書く。その対応で作っている実装を見て書かない (今あるコードは読んでよい)。見て書くと、文書が実装の写しになり、突き合わせても食い違いが出ない
- 1 つの方針で作った文書・実装・テストコードは、同じ PR で出す
- 何が成り立つべきかと、どこで担保するかを、文書の `## 確かめること` に書く (節を置く種別と書き方 → [docs の書き方](docs/platform/rules/docs.md))
- 変えたコードがいずれかの文書の `sources` に含まれていれば、同じ PR の中で、本文が今のコードと合っているかを確かめる (ハッシュだけを更新しない)
- **新規・大規模の対応**: 実装の前に、要件と仕様を `docs/` に書く。これが、あとに続く方針の上流の文書になる。書くこと自体も 1 つの方針として、対応の段を踏む (成果物は文書だけ)。`master` を持つリポジトリでは、仕様は未実装 (`unimplemented: true`) として名前付きの `integration` の上で書き、実装とともに出典 (`sources`) を埋めて未実装を外す。`master` を持たないリポジトリ (nagiyu-platform とテンプレート) では、未実装の文書を使わず、仕様と実装を同じ PR で `develop` へ出す。未実装の文書は `develop` と `master` に入れない (CI が止める)
- Phase 分け・進捗管理は **Issue 本文 + サブ Issue** で行う
- 仕様が不明瞭・矛盾しているときは、判断軸で、聞くかどうかを決める
- docs の分類・配置・frontmatter・理由の書き方は [docs の書き方](docs/platform/rules/docs.md) に従う

---

## モデル運用 (Opus / Sonnet)

コスト最適化のため、**役割ごと**にモデルを使い分ける。

| 役割 | モデル | 理由 |
|---|---|---|
| オーケストレーター (起票を含む) | Opus | 判断・分解・方針・受け入れが中心 |
| 作る担当 (実装、テストコード) | Sonnet | 渡された方針に沿って作ることが中心 |
| 作る担当 (文書) | Opus | 規約 (型、理由の書き方、確かめること) を読んで判断する量が多い |
| レビューの担当 | Opus | 妥当性の検証・判断が中心 (見落とし防止) |

「同一セッションで Opus → Sonnet に切替」ではなく、**作る担当とレビューの担当をサブエージェントとして spawn し、起動のときにモデルを指定する**。

---

## サブエージェントの運用

作る作業とレビューは、オーケストレーターから、サブエージェントの**作る担当**と**レビューの担当**として実行する。それぞれへの指示は、エージェントの定義ファイルではなく、スキル (`issue-flow`、`review`) に同梱してある。引き継ぎはプロンプトで行い、結果は戻り値で受け取る。

- **役割境界**: 作る担当は、自分の成果物だけを作り、作業ツリーへのコミットまで行う。レビューの担当は、指摘を返すだけで、何も直さない。Issue への書き込み、PR の作成、push、dev 環境での確認は、**オーケストレーターが行う**。
- **最終の受け入れはオーケストレーター**: 作る担当の報告を鵜呑みにせず、**テスト / ビルド / diff** で確かめてから先へ進む。集めた成果物に足りないものをどう埋めるかも、オーケストレーターが決める。
- **コンテキストの隔離**: 作る担当には方針だけを渡し、互いの成果物を見せない。レビューの担当には、会話履歴を渡さない。成果物のレビューの担当には、方針と作る担当への指示も渡さない。渡すものと渡さないものは、[開発の手順の規約](docs/platform/rules/development-flow.md) の「レビュー」にある。
- **方針と既存の作りの突き合わせ**: 方針で値やロジックの置き場所を決めるときは、似たものが既存でどう置かれているかを先に確かめ、それに沿って方針を書く。作る担当の結果に、既存の作りとぶつかって足した仕組みや回避策が入っていたら、受け入れる前に自分の置いた前提を疑う。残すなら、判断軸で、聞くかどうかを決める。
- **前提 (要検証)**: 本運用はサブエージェント機構 (モデル指定によるコスト最適化・worktree 並列・background 実行) に依存している。これらは**実運用での検証途上**であり、結果に応じて本ガイドラインを更新する。

---

## コーディング規約（要点）

詳細は [`docs/platform/rules/coding.md`](docs/platform/rules/coding.md) を参照。

### MUST

- TypeScript strict mode 必須
- テストカバレッジ 80% 以上（Jest `coverageThreshold` で自動失敗）
- エラーメッセージは日本語 + 定数化（`ERROR_MESSAGES` オブジェクト）
- UI 層（`components/`, `app/`）とビジネスロジック（`lib/`）を分離
- コメントには WHY を書き、WHAT の言い換えは書かない。経緯は今後の開発に効く制約としてのみ、現在形で書く
- コメントと文書の表記は [表記規約](docs/platform/rules/writing-style.md) に従う

### MUST NOT

- `dangerouslySetInnerHTML` に、サニタイズ (DOMPurify) かエスケープを通していない文字列を渡さない
- コメントで、リポジトリ内のファイル・ドキュメントへの参照に説明を委ねない (外部仕様の URL は可)
- コメントと docs に Issue / PR 番号・Phase 名を書かない

### SHOULD

- JSDoc は原則書く。名前・型・実装から自明なもの (JSDoc 全体・個々のタグとも) は省いてよい

---

## テスト要件（要点）

詳細は [`docs/platform/rules/testing.md`](docs/platform/rules/testing.md) を参照。

- テストファイルは `tests/` 配下に配置（`src/` と分離）
- 副作用がある処理のみモック化、純粋関数はそのまま実行
- E2E: CI は向き先によらず、3 デバイスすべてで流す

---

## リポジトリ概要

- **役割**: nagiyu の統括のリポジトリ。規約・docs・道具の版の決定・CI の検査を持つ。サービスと基盤 (nagiyu/nagiyu-shared-infra) は別のリポジトリにある (→ [`docs/platform/rules/repositories.md`](docs/platform/rules/repositories.md))
- **構成**: npm workspaces (docs-site)
- **技術スタック**: TypeScript + VitePress + Jest

### ディレクトリ構成

```
docs/         # 永続ドキュメント
docs-site/    # docs/ を公開する VitePress サイト
packages/     # @nagiyu/toolchain (道具の版を束ねるパッケージ)
tools/        # アイコンの素材
scripts/      # 人が手で使うスクリプト (Claude Code on the web の Setup Script の正本など)
```

共通ライブラリ (`@nagiyu/common`・`browser`・`react`・`nextjs`・`aws`・`ui`) と CDK の共通部品 (`@nagiyu/infra-common`) は、パッケージごとのリポジトリ (nagiyu/nagiyu-common ほか、nagiyu/nagiyu-infra-common) にあり、変更と publish もそちらで行う。サービスのリポジトリは npm の版を使う。

---

## 実行環境

Claude Code on the web で本リポジトリを扱う際の環境固有の事情と運用方針は [`docs/platform/rules/claude-environment.md`](docs/platform/rules/claude-environment.md) にまとめてある。Playwright / AWS CLI 等の相談を受けたら、まずそのドキュメントを参照する。

要点：

- **環境構築の 2 系統**：claude.ai/code の Setup Script（約 7 日キャッシュ、UI 設定）と `.claude/settings.json` の SessionStart hook（毎セッション）は別物。本リポジトリは前者のみ使い、後者は使わない方針。前者の正本は `scripts/claude-setup/` に種類ごと (package / service) に置く
- **Playwright**：素の `npx playwright install` はベースイメージ同梱の global を呼んでしまうため使わない。プロジェクトローカル CLI（`node_modules/.bin/playwright`）か `npx playwright@<project-version>` を使う
- **AWS CLI**: 毎回 `--profile nagiyu-dev` / `--profile nagiyu-prod` を付ける (`AWS_PROFILE` では切り替わらない)。付けないと `AccessDenied` か `InvalidClientTokenId` になるが、権限不足ではなく呼び方の誤り。読み取りを諦めて人に頼む前に [Claude の AWS アクセス](https://github.com/nagiyu/nagiyu-shared-infra/blob/develop/docs/specs/resource/claude-access.md) を確かめる
- **WebKit の E2E は on-demand**: 手元で `webkit-mobile` の E2E を流すセッションでのみ `playwright install --with-deps webkit` を実行する

セッションを分けて進める際の制約（親子間で何が届き何が届かないか・起動コスト・遅延）は [`docs/platform/rules/claude-sessions.md`](docs/platform/rules/claude-sessions.md) にまとめてある。

---

## PR テンプレート遵守

PR 作成時は `.github/pull_request_template.md` の構造に従い、以下を確実に記述する。

- 変更の概要
- 関連 Issue（`#番号` で参照のみ。`Closes #` は使わない）
- 変更種別のチェック
- 実装チェックリストの完了状況
- テスト内容
- レビューポイント
- 対応しなかったレビューの指摘
- UI 変更がある場合のスクリーンショット

---

## 参考ドキュメント

- 仕事の進め方: [`docs/platform/rules/how-we-work.md`](docs/platform/rules/how-we-work.md)
- Claude の担当の手順: [`docs/platform/rules/claude-assignee.md`](docs/platform/rules/claude-assignee.md)
- 判断軸: [`docs/platform/rules/decision-criteria.md`](docs/platform/rules/decision-criteria.md)
- 作業ブランチと dev 環境のロック: [`docs/platform/rules/branching.md`](docs/platform/rules/branching.md)
- コーディング規約: [`docs/platform/rules/coding.md`](docs/platform/rules/coding.md)
- 表記規約: [`docs/platform/rules/writing-style.md`](docs/platform/rules/writing-style.md)
- アーキテクチャ: [`docs/platform/rules/architecture.md`](docs/platform/rules/architecture.md)
- リポジトリの種類と知ってよい範囲: [`docs/platform/rules/repositories.md`](docs/platform/rules/repositories.md)
- テスト戦略: [`docs/platform/rules/testing.md`](docs/platform/rules/testing.md)
- docs の書き方: [`docs/platform/rules/docs.md`](docs/platform/rules/docs.md)
- Issue の分類: [`docs/platform/rules/issues-and-prs.md`](docs/platform/rules/issues-and-prs.md)
- 共通ライブラリの使い方: [`docs/platform/rules/shared-libraries.md`](docs/platform/rules/shared-libraries.md)
- 実行環境（Claude on Web）: [`docs/platform/rules/claude-environment.md`](docs/platform/rules/claude-environment.md)
- セッション運用の実測と制約: [`docs/platform/rules/claude-sessions.md`](docs/platform/rules/claude-sessions.md)
- 開発の手順: [`docs/platform/rules/development-flow.md`](docs/platform/rules/development-flow.md)
- エージェント資産の住み分け: [`docs/platform/rules/agent-assets.md`](docs/platform/rules/agent-assets.md)
- PR テンプレート: [`.github/pull_request_template.md`](.github/pull_request_template.md)
