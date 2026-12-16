---
name: progress-meeting
description: nagiyu-platform と、外へ出したリポジトリの進捗会議を開くときに使う。人が「進捗どう?」「進捗会議をしたい」と聞いたとき、リポジトリごとの担当を起動して報告を集め、議題の一覧を見せ、人の答えを窓口に届けるとき。
---

# 進捗会議の進め方

このスキルを読んだセッションが、進捗会議の「取次役」を務める。担当を起動して報告を集め、議題の一覧を人に見せ、人の答えを窓口に届けるところまでを、このセッションで行う。

決まりは、次の 3 つの文書にある。**最初に 3 つとも読む。** このスキルには決まりを書き写さず、進める手順と、そのための文面・ひな形だけを置く。規約と食い違ったら、規約に従う。

- [進捗会議の規約](../../../docs/platform/rules/progress-meeting.md): 取次役と担当が、何をしてよいか。報告の項目
- [外へ出したリポジトリの判断軸](../../../docs/platform/rules/decision-criteria.md): 人に聞かずに答えてよい基準
- [Issue の窓口の規約](../../../docs/platform/rules/issue-desk.md): 窓口の動きと、「【担当】」「【判断待ち】」の形式

## 1. 対象のリポジトリ

規約の「対象」に当たる、今のリポジトリ。どれも `nagiyu/` の下にある。外へ出したリポジトリが増減したら、ここを直す。

- nagiyu-platform
- nagiyu-tsconfig
- nagiyu-eslint-config
- nagiyu-eslint-config-next
- nagiyu-playwright-config
- nagiyu-workflows
- nagiyu-common
- nagiyu-browser
- nagiyu-react
- nagiyu-nextjs
- nagiyu-aws
- nagiyu-ui
- nagiyu-infra-common
- nagiyu-template
- nagiyu-package-template
- nagiyu-service-template
- nagiyu-tools
- nagiyu-niconico-mylist-assistant
- share-together
- codec-converter
- stock-tracker
- kabu-biyori
- quick-clip
- livetalk
- nagiyu-portal
- nagiyu-admin
- nagiyu-auth
- nagiyu-shared-infra

## 2. 担当を起動する

1. 対象のリポジトリを、すべて `add_repo` (access: push) で足す。結果が clone を促しても、clone はしない。担当も取次役も `gh api` で読むので、clone は要らない。
2. リポジトリごとに、Agent ツールでサブエージェントを起動する。待たずに続けて起動してよい。

| 引数 | 値 |
|---|---|
| `model` | `sonnet` |
| `run_in_background` | `true` |
| `description` | `進捗会議の担当: <リポジトリ>` |
| `prompt` | 下の文面 |

```
あなたは、nagiyu/<リポジトリ> の「進捗会議の担当」です。出力はすべて日本語で書いてください。

1. docs/platform/rules/progress-meeting.md を読んでください。担当の仕事と報告の形式は、そこに従います。
2. 報告は、最終の応答として返してください。
3. GitHub の操作は gh api の REST で行います (gh pr / gh issue は使えません)。リポジトリの中身 (README、ワークフローなど) も gh api で読みます。
4. dev のロックは、dev アカウントのロックのバケット `nagiyu-dev-lock` を `aws s3 ls --profile nagiyu-dev s3://nagiyu-dev-lock/<リポジトリ名>/ --recursive` で読みます。キーは `{リポジトリ名}/{ブランチ名}/pr-{PR 番号}` の形で、自分のリポジトリ名で始まるものだけを見ます。`{リポジトリ名}/current` の中身は読むだけで、何も書き込まず、消しません。
5. 迷ったら待たずに、分かった範囲で報告し、迷った点を「担当から一言」に書いてください。
```

担当はこのスキルを読まない。担当に伝えることは、この文面と規約がすべてになる。決まりを文面に足さず、規約を直す。

- 報告は、起動から 1〜2 分で届く。失敗した担当は 1 回だけ起動し直し、それでも届かなければ、届かなかったと議題の一覧に書く。

## 3. リリースの Issue を立てる

リリースの Issue は、版の最後の Issue を閉じた窓口が立てるのが基本である。ここでは、その取りこぼしを拾う。報告の「リリースの条件」で、条件を満たし、その版のリリースの Issue がまだ無いリポジトリに、リリースの Issue を立てる。人に聞かずに立てる。立て方 (本文のひな形、マイルストーンを付けないこと、ラベル `claude` の付け方) は、[`release-check`](../release-check/SKILL.md) の「2. リリースの Issue を立てる」に従う。

### 着手可能タイミングが来た Issue に、ラベルを付ける

報告の「窓口を立てる候補」を見て、リポジトリごとに、人に聞かずにラベル `claude` を付ける。決まりは規約の「窓口を立てる」にある。

- 版のマイルストーンが付いた Issue で、着手可能タイミングが来たものは、同じ版の中を問わず、すべてに付ける。dev 環境の排他はロックが担うので、並べない
- マイルストーンを置かないリポジトリ (nagiyu-platform とテンプレート) と、配るものを変えない Issue では、着手可能タイミングが書かれて、来たものだけに付ける
- `Backlogs` の Issue、マイルストーンの無い Issue (配るものを変えない Issue を除く)、着手可能タイミングが書かれていない Issue、まだ来ていない Issue には付けない
- 付けたものは、議題の一覧の「窓口を立てた Issue」に載せる

付け方は、下の「窓口の無い Issue に窓口を立てる」と同じ。権限の判定に止められたら、その場で人に許可を求める。

### 残ったロックを片づける

報告の「dev のロック」を見て、`.hold` 以外のロックで、その PR の Issue が閉じているものを、人に聞かずに消す。消したものは、議題の一覧の「消したロック」に載せる。

```bash
aws s3 rm --profile nagiyu-dev s3://nagiyu-dev-lock/<リポジトリ名>/<ブランチ名>/pr-<PR 番号>
```

Issue が開いたままのもの、`.hold` のもの、develop へマージ済みの integration のロックは、消さずに、議題の「溜まった論点の解消」に入れる。決まりは規約の「残ったロックは、取次役が Issue の状態で、消すか議題にするかを分ける」にある。

### マイルストーンの並びを直す

報告の「マイルストーンの並び」でずれていたリポジトリは、人に聞かずに直す。Issue が付いているマイルストーンは消さず、議題の「マイルストーンの判断」に入れる。

```bash
# 作る
gh api repos/nagiyu/<リポジトリ>/milestones -f title=vX.Y.Z --jq .title
# 閉じる
gh api -X PATCH repos/nagiyu/<リポジトリ>/milestones/<number> -f state=closed --jq .title
# 消す
gh api -X DELETE repos/nagiyu/<リポジトリ>/milestones/<number>
```

## 4. 議題の一覧を作って見せる

報告がそろったら、[`templates/agenda.html`](./templates/agenda.html) を scratchpad にコピーして埋め (リポジトリ内の型は書き換えない)、Artifact で公開する。チャットには、リンクと、議題の番号と表題だけの短い一覧を出す。

議題は、次の 3 つに分けて、この順に並べる。担当の報告の項目が、そのまま振り分けられる。

| 区分 | 入れる報告の項目 |
|---|---|
| 溜まった論点の解消 | 判断待ち、ほかに頼んで待っているもの、閉じ損ねた Issue、窓口が立ち損ねている Issue、消さなかったロック、取り込みの Issue が無い integration |
| マイルストーンの判断 | マイルストーンの無い Issue (リポジトリごとに 1 つの議題にまとめる)、着手可能タイミングが書かれていない Issue (マイルストーンを置かないリポジトリと、配るものを変えない Issue では、`claude` も着手可能タイミングも無い Issue)、版に入っているが、まだ着手できない Issue、Issue が付いていて消せなかったマイルストーン |
| その他 | 担当から一言、レビュー待ちの PR |

議題 1 つに載せるもの:

- 通しの番号、リポジトリ、Issue や PR へのリンク、何の話か
- 選択肢と、窓口または取次役の勧め
- **いつから上がっているか** (判断待ちのコメントの日付、Issue の起票日)。見送りが続いているものを見分けるため
- 人に回した理由 (判断軸のどれに当たるか、どの軸が足りないか)

議題の後ろに、取次役が判断軸で答えたもの (使った軸とともに)、手順 3 で立てたリリースの Issue、直したマイルストーンの並び、窓口を立てた Issue、消したロック、リポジトリごとの状況の表を置く。対応中の Issue は、議題にせず、この表に載せる。

同じ種類の Issue が複数のリポジトリにあるとき (週次のレポートなど) は、1 つの議題にまとめる。

## 5. 人が選んだ議題を決める

人が議題を番号で選ぶ。選ばれたものを 1 件ずつ決める。詳しいことを聞かれたら、その Issue を読むか、`SendMessage` で担当に続きを聞く。

人に頼む作業 (画面での設定、ブランチの削除など) には、作業する画面のリンクを添える。

## 6. 決まったことを届ける

### 窓口に答えを届ける

`get_session` (引数なし) で自分の session_id を確かめてから、「【担当】」のコメントにある URL の session_id に、`send_message` で送る。

```
取次役 (<自分の session_id>) です。<リポジトリ>#<番号> の「【判断待ち】<表題>」への、人の答えを届けます。

答え: <選択肢の記号と、その中身>

補足: <人が添えたこと。無ければこの行は書かない>
```

窓口は返事を送れない。届いたあとの動きは、Issue のコメントと PR で確かめる。

### 窓口に質問する

```
取次役 (<自分の session_id>) です。これは人の答えではなく、質問です。<リポジトリ>#<番号> について、<聞きたいこと>。
返事は、Issue にコメントで書いてください。判断待ちは、そのままにしておいてください。
```

### 窓口の無い Issue に窓口を立てる

ラベル `claude` を付ける。ラベルが無ければ、同じ名前で作ってから付ける。

```bash
gh api repos/nagiyu/<リポジトリ>/labels/claude --jq .name || gh api repos/nagiyu/<リポジトリ>/labels -f name=claude -f color=d97757 -f description="Claude の窓口に見てほしい" --jq .name
```

```bash
gh api repos/nagiyu/<リポジトリ>/issues/<番号>/labels -f "labels[]=claude" --jq '.[].name'
```

## 7. 会議を終える

人が終えると言ったら、会議で出た、規約に足したほうがよいこと (足りなかった判断軸、実態と合わない記述) と、このスキルの手順で詰まったところを、人に伝える。直すかどうかは人が決め、直すなら、会議とは別の対応として進める。

## 気をつけること

- GitHub の操作は `gh api` の REST で行う。`gh pr` や `gh issue` は使えない。
- ツールの結果が英語でも、人への返答は日本語で書く。
- 会議の状態は、このセッションに溜めない。決まったことは、窓口への連絡と GitHub の Issue に残す。次の回は、新しいセッションで開く。
