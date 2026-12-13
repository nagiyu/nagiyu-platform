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

## 本運用の前提（経緯）

かつては GitHub Copilot Agent が開発の主流で、**実装も独立セッション**だったため、引き継ぎのために Issue 本文へ実装詳細まで front-load していた。リブトーク前後で **Claude Code on the web 運用**へ移行し、実装を**サブエージェント化**できるようになったため、引き継ぎのために Issue を厚くする必要はなくなった。

本運用の最大の課題は **セッションをまたぐコンテキストの引き継ぎ**である。以下のフローは、それを「セッションの継ぎ目」に最小限だけ残す思想で組み立てている。ただし Issue 自体は、誰がどのツールで対応しても読める**汎用の記録**として扱う。Claude は Issue を継ぎ目として読み書きするが、Claude 運用の都合で Issue の形を変えず、セッション・サブエージェント等の **Claude 運用の文脈は Issue に書かない**。

### なぜセッションを分けるのか

セッションを分ける目的は、親のコンテキストを守ることだけではない。**意思決定が人と交わる地点を分散させること**が本質である。

- 最上位で細かい設計判断まで決めてしまうと、そこだけコンテキストが肥大して詰む。**最上位は采配に徹する**。
- 子セッションで判断に迷ったら、子が**人に**聞く。親には聞かない。
- **これがサブエージェントとの決定的な違い**。サブエージェントは走り出したら人が介入できない。セッションなら入れる。
- 「人は最上位だけを見る」運用ではない。むしろ**人が各セッションへ降りていく**。

したがって「規模が大きいからセッションを分ける」ではなく、「**意思決定の場を増やしたいからセッションを分ける**」と理解する。物量だけが理由ならサブエージェントで足りる。

---

## セッションロールと対応フロー

対応は **3 つのセッションロール**で進める。ロールは**責務の定義**であり、固定の直線パイプラインではない。規模に応じてロールは**再帰**し、また**畳まれる**（超軽微なら 1 セッションに全部畳む）。

### ロール

| ロール | モデル | 起動ブランチ | 責務 |
|---|---|---|---|
| 起票 | Opus | develop | 状況確認 → **方針（Issue 内容・入れる版）を人に確認** → ざっくり親 Issue 起票（WHY・大スコープ・Phase 見立て）→ 版の integration が無ければ作成 |
| オーケストレーション（再帰） | Opus | integration / develop | Issue から仕様を詰め、規模を見て「自分が末端か／さらに分岐か」を判断。実装の駆動・検証・dev 検証・宿題の切り出しを回す |
| 実装 | Sonnet（サブエージェント） | （オーケスト内） | 渡されたコンテキストで実装＋テストのみ。PR は作らない |

- **各セッションは着手前に自分の上流ゲートを置く（ゲートも再帰する）**: 起票ロールは状況確認のうえ「**どんな Issue を立てるか（スコープ・方針）**」と、版を持つリポジトリでは「**入れる版**」の候補（マイルストーンを付けるのは人）を提案し、**人の承認を得てから着手する**。承認後は、同一セッションで完結する場合も含め、起票・ブランチ作成・オーケスト・実装・Draft PR まで自動で進めてよい。**最上位でゲートを通ったことは、子セッションのゲートを免除しない。** 子・孫セッションも、自分がさらに分岐する前に自分のゲートを持つ。
- **提案には根拠となる基準を添える**: ゲートで推奨を出すときは、それを決める本ファイルの基準のどれに当たるかを書く (integration に載せるか develop へ直接出すかなら「integration の考え方」の条件)。基準を引けない推奨は出さない。規模や手近な理由で決めない。判断どうしに依存があるときは、決まる順に考え、推奨どうしが矛盾しないことを確かめてから並べる。
- **Phase 分けを伴う場合は「進め方」も合意する**: 各 Phase をどう進めるか（別セッションで回す／同一セッション内で連続する）を上流ゲートで提示して合意する。トポロジ自体は固定せず、合意があればどの形でもよい。要は黙ってどちらかに決めて進まないこと。
- **役割・セッションの遷移をサイレントに行わない**: 「計画 → 実装」「Phase → Phase」の境界では地続きで進めず、合意した進め方に沿って進む。
- **手段の都合で、合意した前提を動かさない**: CI・テスト・ツールの制約などは、合意した方針を実現するための手段である。手段の側で障害や不都合が出ても、それを理由に人と合意した方針・構成・順序を変えたり、変えるよう提案したりしない。障害は事実として報告し、合意を見直すかどうかは人が判断する。
- **自分で置いた前提を、合意や制約として扱わない**: 人と合意していないこと (PR の向き先、CI をいつ通すか等) を、守るべき前提にしない。それを守るために合意した前提を曲げそうになったら、障壁は自分の思い込みの側にある。合意の範囲で進める道があれば黙ってそれを選び、合意を崩す案を選択肢として並べない (並べることも「変えるよう提案する」に含む)。
- 起票時はタイトルに種別プレフィックスを付ける。分類のためのラベルは付けない（ラベルは、窓口を呼ぶ合図の `claude` だけを使う）。マイルストーン・Assignee は **Claude が付与しない**（人力で付ける）（→ [Issue の分類](docs/platform/rules/issues-and-prs.md)）。
- **Issue の本文に書く事実は、文書やコードを開いて確かめたものだけにする**。対応するセッションは Issue に書いてあるとおりに動くため、確かめていないことを事実として書かない（→ [Issue の分類](docs/platform/rules/issues-and-prs.md)）。
- **integration の判断は Issue 本文に書かない**（ブランチが存在することで伝わる）。
- **起票するか否かの判断**: develop に入る資材は、「どこで・どの資材が入ったか」を後から追えるよう **基本的に Issue を立てる**。ただし **既存 Issue の管轄内**（その Issue の対応中・dev 反映後に見つかったバグ等、混入源が同じもの）は、同じ Issue の対応の続きであり、元 Issue が対応スコープを持つため **新規起票しない**。起票は強制しない（規模ではなく「独立した資材か／既存 Issue の管轄内か」で判断する）。

### 継ぎ目モデル（コンテキストの引き継ぎ）

Issue / コメントは **「セッションの継ぎ目」をつなぐ媒体**。**継ぎ目をまたがないもの（同一セッション内）は残さない。**

| 継ぎ目 | 媒体 | 書く主体 |
|---|---|---|
| 起票 → オーケスト | ざっくり親 Issue | 起票セッション |
| オーケスト → 子オーケスト（別セッション分割） | サブ Issue（軽め） | 親オーケスト |
| オーケスト → 実装サブエージェント | プロンプト | オーケスト |
| 実装サブエージェント → オーケスト | 戻り値（媒体なし・Issue 書き込みなし） | ―（同一セッション内） |
| 子オーケスト → 親スコープ（再帰の回帰・別セッション） | Issue コメント（任意） | 子オーケスト（Opus） |

- **Issue / コメントへの書き込みは常にオーケストレーター（Opus）が行う。実装サブエージェントは結果を返すだけで、Issue を触らない。**
- サブ Issue は **WHAT・スコープ止まり**で軽くする。HOW は子オーケストが内部で導く。

### 規模に応じた畳み方

- **超軽微**（値戻し・1 ファイル修正・設定追加）: 起票〜実装を **1 セッションに畳む**。
- **小〜中規模**: オーケスト 1 セッション + 実装サブエージェント。
- **大規模**: オーケストが Phase ごとに**新マスターセッション**へ再帰。各 Phase 内の実装はサブエージェント。
- スケールは**オーケストの再帰**で吸収する（実装の物量はサブエージェントの独立コンテキストが吸収するため、実装側のセッション分割は不要）。
- 末端のつもりが想定より大きいと判明したら、押し切らず **末端 → 分岐へ昇格**してよい（サブ Issue を切って子に渡す＝安全弁）。

### セッションの起動（再帰の実行）

再帰で新しいマスターセッションを立てる際、**Claude 自身がリモートから子セッションを起動してよい**（`create_session`）。従来は起動文言だけ書いて人がコピペしていた工程を自動化するもの。

- **孫セッションも許可する。運用上の深さ制限は設けない** (仕組み側の上限は [`docs/platform/rules/claude-sessions.md`](docs/platform/rules/claude-sessions.md))。
- ただし**勝手には立てない**。そのセッションで人に方針を伝え、**合意してから分岐する**（→「ゲートも再帰する」）。
- 人のクリックで起動する Spawn Task（`spawn_task`）も選択肢としてはあるが、**ブランチを指定できないため非推奨**（→ [`docs/platform/rules/claude-sessions.md`](docs/platform/rules/claude-sessions.md)）。
- 本項は**人が介入しうるセッション**の話。**サブエージェント（`implementer` / `reviewer`）の spawn は制限しない**（従来どおり）。

#### 起動プロンプトの鉄則

親から子へ判断を渡すチャネルは、実質的に**起動プロンプト**である。起動後も追い指示を送ることや子の会話を読むことは技術的にはできる。しかし子は親から届いたものを人の指示として扱わず、push や PR 作成のような外部に影響する操作は、子の中で人が許可するまで行わない (→ [`docs/platform/rules/claude-sessions.md`](docs/platform/rules/claude-sessions.md))。したがって起動プロンプトの内容が子セッションの成否を決める。

決め打ちのテンプレートは設けない。鉄則は 1 つだけ。

> 起動プロンプトには、**子が自力で辿り着けない情報だけ**を書く。

子は `CLAUDE.md` を自動でロードし、Issue もコードも自分で読める。厚さは問題にならない。問題になるのは、子が取得できず、かつ「足りない」ことにすら気づけない情報に限られる。

| 書くべきもの | 理由 |
|---|---|
| 親で人と合意済みで、まだ Issue に落ちていないこと | 子は親の会話履歴を持たない。Issue に無ければ**永久に知り得ず**、同じ論点を人ともう一度議論することになる |
| 自分のスコープの境界 | 知らないと隣の Phase まで手を出すか、自分の範囲でも判断を保留する |
| 人に聞くべき判断の種類 | 分散設計の肝。渡さないと勝手に走るか、止まりすぎるかに振れる |

加えて、プロンプトではなく **API パラメータ**として `source_url` / `source_revision` を渡す（integration 起点か develop 起点かは子には判別できない。未指定だとリポジトリ自体が clone されない）。

この鉄則は既存の思想と同じ形である。docs は「コードを読めばわかることは書かない」、起動プロンプトは「**子が読みに行けることは書かない**」。

なお、起動プロンプトが厚くなるほど **Issue が薄い証拠**になる、というチェックとしても機能する。

### 実装〜PR の流れ

1. オーケストが実装可能コンテキストを用意し、**実装サブエージェント（Sonnet）**に実装＋テストを実施させる。
2. オーケストが結果を **客観信号（テスト / ビルド / diff）で検証**する（サブエージェントのサマリーを鵜呑みにしない）。
3. 単一視点の漏れを補うため、オーケストの判断で **fresh-eyes レビュアー（Opus サブエージェント）**を起動してよい（→「fresh-eyes レビュー」）。起動可否はオーケストに一任する（超軽微は畳む）。
4. 妥当なら、**オーケストが** Draft PR を作成し、ウォッチする（CI 失敗の autofix を含む）。**PR 作成はサブエージェントにさせない。**
5. **実装単位（サブエージェント 1 回）ごとに小さい Draft PR + 人力レビュー**とする（大粒度レビューは避ける）。
    - 粒度の目安は **PR の差分 1000 行程度**（追加 + 削除。画像などのバイナリと、`package-lock.json` などの自動生成ファイルは数えない）。人力レビューで確認しきれる上限に合わせている。実装サブエージェントへの切り出しも、この粒度を目安にする。
    - 分割は**ビルド・動作が壊れない単位**で行う。各 PR を単独でマージしても壊れないこと。
    - あくまで目安であり、壊さずに分割するのが難しい場合は超えてよい。
6. ★ 人がレビュー・Ready 化・マージ ★（Claude は介入しない）。

### 人ゲートと PR

- PR は **必ず Draft で作成**し、`.github/pull_request_template.md` を埋める。
- 各実装単位の Draft PR は、版を持つリポジトリでは、配るものを変える変更は `integration/vX.Y.Z`、配るものを変えない変更 (docs、運用ルールなど) は `develop` をターゲットにする。nagiyu-platform とテンプレートは、`develop` へ直接出す (→「integration の考え方」)。
    - 前の PR の上に積む PR は、前の PR のブランチをターゲットにする (差分を自分の分だけにするため)。前の PR が取り込まれてブランチが消えると、ターゲットは自動で切り替わる。そのとき CI が走らなければ、ターゲットのブランチを取り込んで push し、発火させる。
- PR タイトルは「何を変えるか」を文で書き、種別プレフィックスは付けない（→ [Issue の分類](docs/platform/rules/issues-and-prs.md)）。
- PR には `Closes #` 等の closing keyword を書かず、関連 Issue は `#番号` で参照するだけにする。Issue のクローズ時期はロールで分け、その時点で開いていれば Claude が手動でクローズする。
    - **親（メイン）Issue**: 版を持つリポジトリでは、integration で確認 (下記) を終えた時点でクローズする。マイルストーンを持たないリポジトリ (nagiyu-platform とテンプレート) では、develop に載って確認を終えた時点でクローズする。
    - **サブ Issue**: integration 等のトピックブランチへ取り込まれ、確認を終えた時点でクローズしてよい (進捗を可視化するため)。
    - 確認は次のとおり。
        - **反映確認**: dev へデプロイされる取り込みのたびに (integration への取り込みの後と、リリースで develop へ入れた後の両方で)、デプロイが成功し、資材が dev に載って各サービスが応答すること。確認の前に、`{リポジトリ名}/current` で自分の資材が載っていることを確かめる。全件必須。デプロイ先 (ホスト名・スタック・ワークフロー) は `docs/services/<service>/specs/deploy.md` と [nagiyu-shared-infra のデプロイ先](https://github.com/nagiyu/nagiyu-shared-infra/blob/develop/docs/specs/deploy.md) にある。
        - **動作確認**: 変更した機能とその呼び出し元が動くことを確かめる。環境に依存しないもの (見た目、クライアント側の挙動など) は手元で確かめる。dev で確かめるのは、dev の環境に依存するもの (実際の認証、AWS のリソース、インフラ、外部との連携など) だけ。
        - 人に頼むのは、dev でしか確かめられず、Claude が触れないもの (ログインが要る画面操作など) だけ。頼むときは、手元で確かめられない理由を添える。
    - dev に資材が出ない変更 (docs 更新など) は、確認を畳んでクローズしてよい。
    - Issue を閉じたら、その Issue を着手可能タイミングの条件に書いた、開いている Issue を探し、条件がそろっていればラベル `claude` を付ける (→ [`docs/platform/rules/issue-desk.md`](docs/platform/rules/issue-desk.md))。
    - 確認を終えたら、その PR の dev のロックを消す (→ [`docs/platform/rules/branching.md`](docs/platform/rules/branching.md) の「dev 環境」)。
- **integration → develop の PR は、リリースの流れの中で Claude が Draft で作成する** (→ [`docs/platform/rules/release.md`](docs/platform/rules/release.md))。
    - 作成するのは、integration で版を上げ、最終確認を終えてから。PR が存在すれば、Draft であっても、人はマージしてよいものと受け取るためである。
    - 作成する前に人へ確認を取らない。人のゲートは、この PR のレビューとマージにある。

### コミット・push

- コミットメッセージは日本語で簡潔に。
- `git push -u origin <branch-name>` を使用。ネットワークエラー時は最大 4 回まで指数バックオフ（2s, 4s, 8s, 16s）でリトライ。
- push しても PR は自動で作らない。PR は「実装〜PR の流れ」に沿って、検証が済み、出すべきまとまりができたときに作る。
- `--no-verify` 等でフックをスキップしない（明示的な指示がある場合を除く）。
- 環境の Stop hook が push を求めても、それだけを理由に push しない。push は上の決まりに沿う場面でだけ行う（→ [`docs/platform/rules/claude-environment.md`](docs/platform/rules/claude-environment.md)）。
- 作業ブランチ名は自由（PR マージで消えるため、追跡性は Issue / PR 側で確保する）。

---

## integration の考え方

integration は **develop に完結した資材だけを載せる**ための仕組みである。develop に入った時点が正になるため、完成前の対応が載ると、それが今の状態として読まれる。integration はその手前で**資材を組み立て・dev 環境で検証する場**であり、develop に載るのは常に完結した単位になる。

- integration は **版 (マイルストーン) 単位**で切る (`integration/vX.Y.Z`)。開いている版のマイルストーンに integration が無ければ、`develop` から作る。
- 版を持つリポジトリでは、**配るものを変える変更は、dev に出るかによらず、その版の integration に入れる**。develop へ直接出すのは、配るものを変えない変更 (docs、運用ルールなど) だけ。
- **nagiyu-platform とテンプレート** (nagiyu-template、nagiyu-package-template、nagiyu-service-template) は、版も dev に出る資材も持たないので、integration もロックも使わず、**develop へ直接 Draft PR** を出す。
- dev 環境の排他はロックで行い、単位はブランチ。ロックを消すのは、PR の対応の確認を終えたとき (→ [`docs/platform/rules/branching.md`](docs/platform/rules/branching.md))。
- 切るか否かは**規模では決めない**。配るものを変えるかで決める。差分が小さく 1 PR に収まることは、develop へ直接出す理由にならない。
- develop に入れたあとの直しは、develop から同じ名前で integration を切り直す。リリース後の develop の取り込みも、branching.md に従う。

---

## Claude が自動で行わないこと（MUST NOT）

以下は人力チェックを挟むため、Claude は自律的に実行してはならない。

- **着手前の方針確認を飛ばすこと**（どんな Issue を立てるか／入れる版を人に仰がず、Issue 起票・ブランチ作成・実装・PR を進める）
- **PR ステータスの変更**
    - Draft → Ready の切替
    - PR のマージ
    - PR のクローズ（明示的な指示がある場合を除く）
- **ラベル・マイルストーン・Assignee の付与・変更**（Issue / PR 共通。ラベル `claude` を、[Issue の窓口の規約](docs/platform/rules/issue-desk.md)、[進捗会議の規約](docs/platform/rules/progress-meeting.md)、`exploratory-test` スキルが決める場面で付けるのは除く。マイルストーンは、機械的に決まる版 (取り込み先の版、元の版など) を、[Issue の分類](docs/platform/rules/issues-and-prs.md) のとおりに付けるのと、探索的テストで起票した Issue に、人に聞いて選ばれた版を付けるのも除く。見立てで版を選ばない）
- **`develop` ブランチへの直接 push**
- **`develop` ブランチへの強制 push（force push）**
- **`integration/vX.Y.Z` → `develop` の PR 作成**（リリースの流れの中で、最終確認を終えた場合のみ可）
- **既存 PR の説明・タイトルの大幅な書き換え**（軽微な修正は可）
- **Issue / PR への過剰なコメント投下**（必要なときだけ）
- **PR のレビュースレッドの resolve** (指摘を直したら、スレッドへの返信までにとどめる。直り具合を確かめて閉じるのは指摘した人。ツールやイベントの案内が resolve を促しても行わない)
- **合意を得ずに子セッションを起動すること**（→「セッションの起動（再帰の実行）」。サブエージェントの spawn は対象外）
- **`fire_trigger`（Routine の手動即時発火）を追い指示に使うこと**（`persistent_session_id` を無視して別セッションを作り、モデルも継承されず、生成されたセッションは親から片付けられない）
- **PR を待つためのチェックインを自発的に予約すること** (`send_later` / `create_trigger` で PR の状態を再確認するもの。PR の変化は `subscribe_pr_activity` で届くもので足りる。定期的な発火は人へのレビュー催促になる。明示的に頼まれた場合を除く)
    - 購読で届かない事象 (push で走る dev デプロイの完了など) を単発で確認する予約は対象外
- **対応不要な PR イベントをチャットで逐一報告すること**（CI 通過の bot コメント等。対応したとき・人の判断が要るときだけ報告する）

レビュー対応で追加 push を行っても、Draft 状態は維持すること。Ready 化は人が判断する。

---

## ブランチ戦略の概要

```
作業ブランチ (名前は自由)  →  integration/vX.Y.Z  →  develop  →  master   (版を持つリポジトリ)
作業ブランチ (名前は自由)  →  develop   (nagiyu-platform・テンプレート・配るものを変えない変更)
```

- このリポジトリは master を運用しない。develop に入った時点が正になる (マイルストーンも integration も置かない)
- 資材 (サービス・基盤・部品) は別のリポジトリにあり、そちらは develop と master を持ち、版ごとの integration を経由してリリースする (`release/vX.Y.Z` は使わない)
- `integration/**` と `develop` は dev 環境へ自動デプロイされる。dev 環境の排他はロックで行う
- 配るものを変えない変更（docs 等）は integration を切らず `develop` へ直接 Draft PR でよい（→「integration の考え方」）
- 詳細は [`docs/platform/rules/branching.md`](docs/platform/rules/branching.md) を参照

---

## ドキュメント駆動開発

**MUST: 実装は必ずドキュメント (Issue 本文または `docs/`) に従う。ドキュメントなしに実装しない**

- **新規・大規模の対応**: 実装の前に、要件と仕様を `docs/` に書く。仕様は未実装 (`unimplemented: true`) として書き、版を持つリポジトリでは、その Issue のマイルストーンの版の integration の上で進め、実装とともに出典 (`sources`) を埋めて未実装を外す。マイルストーンを持たないリポジトリ (nagiyu-platform とテンプレート) では、未実装の文書を使わず、仕様と実装を同じ PR で develop へ出す。未実装の文書は develop と master に入れない (CI が止める)
- **小規模の対応**: Issue 本文と、セッション内のコンテキスト (オーケストから実装サブエージェントへのプロンプト) で進める (→「継ぎ目モデル」)。変えたコードがいずれかの文書の `sources` に含まれていれば、同じ PR の中で `docs-write` スキルに沿って文書を直す (ハッシュだけを更新せず、本文が今のコードと合っているかを確かめる)
- **既存機能の仕様を変えるとき**: 文書とコードのどちらを先に直すかは決めない
- 実装タスクのフェーズ分け・進捗管理は **Issue 本文 + サブ Issue** で行う
- 仕様が不明瞭・矛盾している場合は **実装を停止し、Issue コメントで報告して人に判断を仰ぐ**
- docs の分類・配置・frontmatter・理由の書き方は [docs の書き方](docs/platform/rules/docs.md) に従う

---

## モデル運用（Opus / Sonnet）

コスト最適化のため、**ロール単位**でモデルを使い分ける。

| ロール | モデル | 理由 |
|---|---|---|
| 起票・オーケストレーション | Opus | 判断・分解・設計・検証が中心 |
| 実装（サブエージェント） | Sonnet | 渡されたコンテキストに沿った実装が中心 |
| fresh-eyes レビュー（サブエージェント） | Opus | 妥当性の検証・判断が中心（見落とし防止） |

- 「同一セッションで Opus → Sonnet に切替」ではなく、**実装を Sonnet サブエージェントとして spawn する**（Agent ツールのモデル指定）。
- 実装担当への引き継ぎは**プロンプト**で行う（→「継ぎ目モデル」）。

---

## サブエージェント運用

実装はオーケストレーターから **サブエージェント**として実行する。

- **役割境界**: 実装サブエージェントは**実装＋テストのみ**を行い、ワークツリーへのコミットまで実施する。PR 作成・Issue 操作・dev 検証は**オーケストレーターの責務**。
- **客観検証**: オーケストレーターはサブエージェントのサマリーを鵜呑みにせず、**テスト / ビルド / diff** で結果を検証してから PR を作成する。
- **方針と既存の作りの突き合わせ**: 方針で値やロジックの置き場所を決めるときは、似たものが既存でどう置かれているかを先に確かめ、それに沿って方針を書く。サブエージェントの結果に、既存の作りとぶつかって足した仕組みや回避策が入っていたら、受け入れる前に自分の置いた前提を疑う。残すなら人に確かめる。
- **制約の焼き込み**: 実装担当は [`.claude/agents/implementer.md`](.claude/agents/implementer.md) にカスタム定義し、リポジトリ規約（エラーメッセージ日本語+定数・カバレッジ 80%・UI/ロジック分離）を定義側に持たせる。これによりオーケストレーターの責務肥大を防ぐ。
- **前提（要検証）**: 本運用はサブエージェント機構（モデル指定によるコスト最適化・worktree 並列・background 実行・SendMessage による継続・`.claude/agents/` カスタム）に依存している。これらは**実運用での検証途上**であり、パイロットの結果に応じて本ガイドラインを更新する。

### fresh-eyes レビュー

オーケストレーター単独の検証は**単一視点ゆえの漏れ**が起こりうる。これを補うため、オーケストレーターは [`.claude/agents/reviewer.md`](.claude/agents/reviewer.md)（Opus）を **fresh-eyes（白紙視点）レビュアー**として起動できる。最終の人力レビューでの手戻り・見落としを減らすのが狙い。

- **コンテキスト隔離**: レビュアーには**実装方針・implementer へのプロンプト・会話履歴を渡さない**。diff・成果物だけを別コンテキストで評価させ、先入観を排す（fresh-eyes 要件は別コンテキストで走るサブエージェントでしか満たせない）。
- **起動はオーケストレーターに一任**: 規模・リスクに応じて起動可否を判断する（超軽微なら畳んでよい）。客観信号検証（テスト / ビルド / diff）を**置き換えるものではなく補強**する。
- **役割境界**: レビュアーは**妥当性の評価のみ**を行い、指摘を「**クリティカル / 仕様確認要 / 軽微**」に区別して返す。修正・PR 作成・Issue 操作は行わない（いずれもオーケストレーターの責務）。
- **指摘の扱いと最終判断**: 最終判断はオーケストレーターが持つ。軽微・通常の指摘は**そのまま修正**してよいが、**クリティカル / 仕様確認要のものは人に指示を仰ぐ**（独断で大きく方針転換しない）。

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
- UI 変更がある場合のスクリーンショット

---

## 困ったときの停止判断

以下の状況では作業を停止し、Issue コメントまたはチャットで人に判断を仰ぐ。

- ドキュメントに不明瞭・矛盾がある
- 設計上の重要な分岐判断が必要
- 既存の運用ルールと矛盾する指示を受けた
- 破壊的・不可逆な操作（force push、ブランチ削除、本番リソース変更等）を要求された
- 複数 PR / Issue にまたがる広範囲な変更が必要になった

---

## 参考ドキュメント

- ブランチ戦略: [`docs/platform/rules/branching.md`](docs/platform/rules/branching.md)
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
- エージェント資産の住み分け: [`docs/platform/rules/agent-assets.md`](docs/platform/rules/agent-assets.md)
- PR テンプレート: [`.github/pull_request_template.md`](.github/pull_request_template.md)
