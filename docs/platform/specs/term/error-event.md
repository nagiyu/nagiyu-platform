---
sources: []
---

# ErrorEvent (エラーイベント)

プラットフォーム上で起きた失敗を表す 1 件の記録。各サービスと CloudWatch Alarm から集め、Admin で一覧する。

## 説明

| 項目 | 内容 |
|---|---|
| eventId | 一意の ID |
| serviceId | 発生元のサービス ID |
| source | `application` (アプリが自分で報告)、`cloudwatch-alarm`、`batch-event` (AWS Batch のジョブ失敗)、`manual` |
| severity | `info`、`warning`、`error`、`critical` |
| title / message | 一覧の見出しと、詳細の本文 |
| context | 元のペイロードなどを入れた JSON 文字列 |
| occurredAt | 発生時刻 (epoch ミリ秒) |

- 集めてから通知するまでの流れは[エラー通知の経路](../../../services/admin/specs/flow/error-notification.md)にある
- 保存先は共有の[エラーイベントのテーブル](../data/error-events.md)。書いたあとは変更しない。180 日で自動削除する。キーの設計もそこにある
