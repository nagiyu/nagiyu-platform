---
sources: []
---

# 共通 UI コンポーネントの規約

`@nagiyu/ui` の共通コンポーネントを、サービスがどう使うかの規則と、その理由。`@nagiyu/ui` は nagiyu/nagiyu-ui にあり、部品の使い方と振る舞いはそのリポジトリの `docs/` にある。サービスからの MUI の直接 import の制限は `@nagiyu/ui/eslint` が ESLint で強制し、ほかは強制している設定がなく、レビューで守らせる。強制する設定がこのリポジトリの外にあるため、出典は持たない。

## サービスでの使い方

### ラップ済みの MUI コンポーネントは、サービスから直接 import せず `@nagiyu/ui` から import する

対象は `Button`、`TextField`、`Checkbox`、`Chip`、`Link`、`Select`、`MenuItem`、`FormControl`、`InputLabel` である。`@mui/material` からの import と、`@mui/material/Button` のような個別パスからの import のどちらも `no-restricted-imports` がエラーにする。設定は `@nagiyu/ui/eslint` にある。web の `eslint.config.mjs` は、`@nagiyu/eslint-config/base`・`@nagiyu/eslint-config-next` と並べて、この設定を読む。

共通化をレビューだけに頼ると、サービスごとに同じ部品の見た目と挙動がずれていく。機械的に止めれば、ずれの入り口が無くなる。プラグインを足さず標準ルールで済むため、保守するものも増えない。`sx` の中身までは縛らない。縛るコストに見合わないため、レビューで見る。

### レイアウトの部品、テーマの基盤、MUI の型は、MUI を直接使ってよい

`Box`、`Container`、`Grid`、`Stack`、`Typography` と、`SxProps`、`Theme` などは制限の対象に入れていない。レイアウトの部品は、MUI でも他のライブラリでもほぼ同じ API になり、ラップしても薄すぎて統制の価値がない。`CssBaseline`、`ThemeProvider`、`AppRouterCacheProvider` も制限していないが、これらの定型はサービスで書かず、次の規則のとおり共通の部品に任せる。今、サービスが直接 import している箇所はない。

### `ServiceLayout` か `AppThemeProvider` を使い、`AppRouterCacheProvider` と `ThemeProvider` と `CssBaseline` の定型を自前で書かない

`ServiceLayout` を採用するサービスは、ルートレイアウトで `ServiceLayout` をそのまま使う。採用しないサービスは `AppThemeProvider` を使う。定型を各サービスが持つと、テーマの当て方が食い違う。例外として、stock-tracker の web は `ThemeRegistry` (`components/ThemeRegistry.tsx`) を経由して `ServiceLayout` を使う。

### ナビゲーション、アカウント周り、利用規約は共通の部品に任せる

- サービスは独自の `Navigation` を作らず、項目を `Header` に渡す。権限による出し分けも `Header` の `requiredPermission` に任せ、判定を自前で書かない。バッジなどは `Header` を作り直さず `actions` に渡す。
- ログアウトと退会の導線は、本体の画面に自前で並べず、`Header` のアカウントメニューに寄せる。退会フローの実体はサービスが持ち、コールバックで渡す。
- ログインのあるサービスは、セッションからヘッダーを組み立てる処理を自前で書かず、`SessionHeader` を使う。
- 利用規約とプライバシーポリシーは、ダイアログでもページでも `LegalSections` で描画する。サービス独自の文面も `@nagiyu/ui` のデータ形式で渡す。見た目をサービス間で揃えるため、描画部品にはオプションを持たせない。オプションを足すと、同じ描画がまた分かれていく。
- 課金を受けるサービスは、特定商取引法に基づく表記を、`@nagiyu/ui` の共通のデータと表示部品で描画する。ページは各サービスが自分のサービスに置き、文面を自前で持たない。文面が食い違うのを防ぐためである。

### 重い依存や ESM のみの依存を持つ部品は、barrel に混ぜず subpath export で提供する

例は `next-auth` に依存する `SessionHeader` で、`@nagiyu/ui/session-provider` から import する。barrel から re-export すると、無関係な部品を import しただけで、`@nagiyu/ui` を使う全サービスがその依存を読み込む。サービスの Jest が ESM を変換する設定を持たないと、それだけで落ちる。依存は `@nagiyu/ui` の `peerDependencies` に置き、実際に使うサービスが用意する。

### MUI を直接使うときは、理由を書いた `eslint-disable-next-line` を付ける

```tsx
// eslint-disable-next-line no-restricted-imports -- 数値入力の step/min/max (slotProps.htmlInput) が共通の TextField にない
import { TextField } from '@mui/material';
```

理由のない disable は書かない。理由を必須にすると、grep で例外の箇所を洗い出し、共通の部品が育ったときに置き換えられる。

Radio グループの `FormControl` (fieldset と legend の意味づけに使う) と、MUI の `Menu` の子の `MenuItem` は、共通の部品で置き換えられないため、この方法で例外にする。

### 共通の部品が足りないときは、理由付きの disable で MUI を使って進め、`@nagiyu/ui` の改修を別に起こす

サービスの実装を共通部品の改修待ちで止めない。改修は nagiyu/nagiyu-ui で行う。共通の部品が育って新しい版が出たら、サービスの側を切り替えて disable を外す。共通部品を足す条件は、2 つ以上のサービスで使う見込みがあることである。見込みは Issue か PR のコメントに、根拠 (実例か計画) を書いて示す。

## CSS

### 色、余白、文字などの値は、デザイントークンから取る

トークンの構造は `@nagiyu/ui` の仕様 (デザイントークン) にある。サービスのルートレイアウトでは、`@nagiyu/ui/tokens.css` と `@nagiyu/ui/base.css` をこの順に import する。

### 全サービスに当てるグローバル CSS は `@nagiyu/ui/base.css` に任せ、サービスでリセットを書き直さない

サービスごとにリセットが違うと、同じ部品でも余白やリンクの見た目がサービスによって変わる。サービス側のグローバル CSS には、そのサービス固有の指定だけを置き、base の後に import する。

### フォント、背景色、文字色、ダークモードは、グローバル CSS では扱わない

MUI のテーマと `CssBaseline` に任せる。body への指定は、後から当たる `CssBaseline` に上書きされるため、グローバル CSS に書いても効かない。

### Tailwind などの CSS フレームワークのグローバルなリセットを持ち込まない

base のリセットと二重に当たり、フォーム部品の見た目などがサービスごとに食い違う。

### `html` と `body` に `overflow-x: hidden` を置かない

はみ出した部分が横スクロールできずに切り落とされ、読めなくなる。ページの `scrollWidth` を見る E2E でもはみ出しを検知できなくなる。はみ出しは、はみ出す要素の側で直す。例外として、admin の web と tools の `globals.css` は今 `html` と `body` に置いている。

### 空白のない長い文字列には `overflow-wrap: anywhere` を付ける

対象は URL、ファイル名、メールアドレス、ID などである。`break-word` は表示上の折り返しだけを変え、要素の最小幅は長い 1 語の幅のまま残る。flex の子や表のセルは、既定ではこの最小幅より縮まないので、`break-word` では隣のボタンが押し出されたままになる。`anywhere` は最小幅の計算にも効くため、親に `min-width: 0` を足さなくても縮む。

- `html` や `body` など全体にかける共通の指定にはしない。表の列の幅の配り方まで変わり、意図しない列が潰れる。
- 表のセルに付けるときは、最小幅も一緒に付ける。表は空いた幅を列に配るとき、最小幅の小さい列から削る。`anywhere` で最小幅がほぼ 0 になった列は細く潰され、短い値まで途中で割れる。

### 列の多い表は、表の中で横スクロールさせ、ページ全体は広げない

見出しと操作ボタンの列は、折り返さない指定にする。日本語の見出しはどこでも折り返せるため、指定がないと 1 文字ずつ縦に並ぶまで潰れる。空状態の文言は表の外に置く。表の行に置くと、横スクロールする表の幅の中央に置かれ、狭い画面では見えない位置に出る。

### 和文のラベルと値を 1 行に並べるときは、ラベルを折り返さない

値に `anywhere` を付けても、ブラウザは先にラベルの途中 (和文の文字間) で改行する。
