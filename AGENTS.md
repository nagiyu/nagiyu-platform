# AGENTS.md - nagiyu-platform エージェント共通指示

本ファイルはリポジトリで動作するすべての AI エージェント（Claude・Codex 等）が実行前に読み込む共通指示です。

---

## 言語

**MUST: すべての出力（コメント・Issue 報告・PR 説明等）は日本語で記述すること**

- コードスニペット・エラーメッセージ内の英語はそのまま保持する
- TypeScript / Next.js / React などの技術用語は英語のまま使用する

---

## リポジトリ概要

- **役割**: nagiyu の統括のリポジトリ。規約・docs・道具の版の決定・CI の検査を持つ。サービスと基盤 (nagiyu/nagiyu-shared-infra) は別のリポジトリにある (→ `docs/platform/rules/repositories.md`)
- **構成**: npm workspaces (docs-site)
- **技術スタック**: TypeScript + VitePress + Jest

### ディレクトリ構成

```
docs/             # 永続ドキュメント
docs-site/        # docs/ を公開する VitePress サイト
packages/         # @nagiyu/toolchain (道具の版を束ねるパッケージ)
tools/            # アイコンの素材
tasks/            # 開発時一時ドキュメント（完了後に削除）
```

共通ライブラリ (`@nagiyu/common`・`browser`・`react`・`nextjs`・`aws`・`ui`) と CDK の共通部品 (`@nagiyu/infra-common`) は、パッケージごとのリポジトリ (nagiyu/nagiyu-common ほか、nagiyu/nagiyu-infra-common) にあり、変更と publish もそちらで行う。サービスのリポジトリは npm の版を使う。

---

## コーディング規約

詳細: `docs/platform/rules/coding.md`

### MUST

- TypeScript strict mode 必須
- テストカバレッジ 80% 以上（Jest `coverageThreshold` で自動失敗）
- エラーメッセージは日本語 + 定数化（`ERROR_MESSAGES` オブジェクト）
- UI 層（`components/`, `app/`）とビジネスロジック（`lib/`）を分離

### MUST NOT

- `dangerouslySetInnerHTML` に、サニタイズ (DOMPurify) かエスケープを通していない文字列を渡さない

---

## テスト要件

詳細: `docs/platform/rules/testing.md`

- テストファイルは `tests/` 配下に配置（`src/` と分離）
- 副作用がある処理のみモック化、純粋関数はそのまま実行
- E2E: Fast CI は `chromium-mobile` のみ、Full CI は全デバイス

---

## ブランチ戦略

詳細: `docs/platform/rules/branching.md`

```
作業ブランチ (名前は自由)  →  integration/**  →  develop  →  master
                          (Fast CI)      (Full CI)   (本番)
```

- 作業ブランチ名は自由
- PR のターゲットは原則 `integration/{issue-number}-{slug}` または `develop`

---

## ドキュメント駆動開発

- 実装は必ずドキュメントに従う。ドキュメントなしに実装しない
- 開発時ドキュメントは `tasks/{feature-name}/` に置く（完了後に `docs/` へ永続化・削除）
- 仕様が不明瞭・矛盾している場合は実装を停止し、Issue コメントで報告する

---

## 参考ドキュメント

- コーディング規約: `docs/platform/rules/coding.md`
- アーキテクチャ: `docs/platform/rules/architecture.md`
- テスト戦略: `docs/platform/rules/testing.md`
- ブランチ戦略: `docs/platform/rules/branching.md`
- 共通ライブラリの使い方: `docs/platform/rules/shared-libraries.md`
- エージェント指示: `.github/agents/`
