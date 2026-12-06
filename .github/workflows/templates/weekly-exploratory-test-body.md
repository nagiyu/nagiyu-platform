## 🔎 週次の探索的テスト

この Issue は自動作成されました。全サービスをローカルで起動して探索的にテストし、見つかった問題を Issue として起票してください。

## 📋 実行情報

- 作成日時: {{CREATE_TIME}}
- 次回作成予定: {{NEXT_DATE}}

---

## 🎯 この Issue の責務

この Issue で行うのは、探索と、見つかった問題の起票までです。修正は、起票した各 Issue で行います。手順の詳細は [`exploratory-test`](.claude/skills/exploratory-test/SKILL.md) スキルにあります。

1. 全サービスをローカルで起動して探索する
2. 見つかったものを裏取りし、既存の Issue との重複を確かめて、起票する (重なるものは既存の Issue への追記にする)
3. 起票した Issue (と追記した Issue) の一覧をこの Issue にコメントで残し、人に見せる。見送ったものは記録しない
4. この Issue をクローズする

探索の途中では、人に尋ねない。判断に迷うものも起票し、迷った点を本文に書く。対応するかどうかは、起票した Issue を見て人が決める。起票の基準は、スキルの「起票の進め方」にある。タイトルとラベルは [Issue の分類](docs/platform/rules/issues-and-prs.md) に従う。

---

## 🧪 起票した Issue の扱い

探索で毎回確実に再現する問題や、守るべき振る舞いは、E2E に組み込む候補になります。組み込むかどうかは、起票した Issue の中で検討します。

---

## 📚 参考ドキュメント

- [Issue の分類](docs/platform/rules/issues-and-prs.md)
- [テスト戦略](docs/platform/rules/testing.md)

---

**自動作成**: `weekly-exploratory-test.yml`
