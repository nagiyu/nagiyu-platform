---
sources: []
---

# ErrorEvent (エラーイベント)

プラットフォーム上で起きた失敗を表す 1 件の記録。各サービスと CloudWatch Alarm から集め、Admin で一覧する。

## 説明

項目 (識別子、発生元、重大度、見出しと本文、元のペイロード、発生時刻) の型と、`source` と `severity` の取りうる値は nagiyu/nagiyu-common の `docs/error-event.md` にある。

- 集めてから通知するまでの流れは[エラー通知の経路](https://github.com/nagiyu/nagiyu-admin/blob/develop/docs/specs/flow/error-notification.md)にある
- 保存先は共有の[エラーイベントのテーブル](../data/error-events.md)。書いたあとは変更しない。180 日で自動削除する。キーの設計もそこにある
