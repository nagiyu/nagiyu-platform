#!/usr/bin/env python3
"""
週次npm管理レポート Issue の本文を生成するスクリプト

各チェックスクリプト（check-npm-audit.sh / check-npm-outdated.sh /
check-duplicates.sh / check-version-inconsistency.sh / check-toolchain-range.mjs /
check-ci-image-tag.mjs）は「再実行で得られる
情報は載せない」方針のもと、markdown ではなく単一行JSON（事実のみ）を出力する。
本スクリプトはそれらをBase64デコード・JSONパースしたうえでテンプレートに
埋め込み、本文レイアウトを一元管理する。

環境変数:
  OUTDATED - check-npm-outdated.sh の出力（Base64エンコード済みJSON）
  AUDIT - check-npm-audit.sh の出力（Base64エンコード済みJSON）
  DUPLICATES - check-duplicates.sh の出力（Base64エンコード済みJSON）
  INCONSISTENCY - check-version-inconsistency.sh の出力（Base64エンコード済みJSON）
  TOOLCHAIN_RANGE - check-toolchain-range.mjs の出力（Base64エンコード済みJSON）
  CI_IMAGE_TAG - check-ci-image-tag.mjs の出力 (Base64 エンコード済み JSON)
  NEXT_DATE - 次回チェック予定日
  CREATE_TIME - 作成日時
"""

import base64
import json
import os
import re
import sys
from datetime import datetime
from zoneinfo import ZoneInfo

ERROR_MESSAGES = {
    'DECODE_FAILED': 'Base64のデコードに失敗しました（{name}）: {error}',
    'JSON_PARSE_FAILED': 'JSONの解析に失敗しました（{name}）: {error}',
    'TEMPLATE_NOT_FOUND': 'テンプレートファイルが見つかりません: {path}',
    'CI_IMAGE_TAG_NO_REASON': 'CI の共通のイメージのタグの検査が失敗を返しましたが、理由が出ていません。check-ci-image-tag.mjs の出力を確かめてください',
    'CI_IMAGE_TAG_EMPTY': 'CI の共通のイメージのタグの検査の出力がありません。check-ci-image-tag.mjs の実行のログを確かめてください',
    'CI_IMAGE_TAG_NOT_OBJECT': 'CI の共通のイメージのタグの検査の出力がオブジェクトではありません。check-ci-image-tag.mjs の出力を確かめてください',
    'CI_IMAGE_TAG_ERROR_NOT_BOOL': 'CI の共通のイメージのタグの検査の出力の error が真偽値でも null でもありません。check-ci-image-tag.mjs の出力を確かめてください',
    'CI_IMAGE_TAG_NOT_LIST': 'CI の共通のイメージのタグの検査の出力の {key} が配列でも null でもありません。check-ci-image-tag.mjs の出力を確かめてください',
    'CI_IMAGE_TAG_ITEM_TYPE_INVALID': 'CI の共通のイメージのタグの検査の出力の {key} の要素が{expected}でも null でもありません。check-ci-image-tag.mjs の出力を確かめてください',
}

TEMPLATE_PATH = '.github/workflows/templates/weekly-npm-body.md'

# 検査の出力が無いことを、空のオブジェクトと区別するための印。CI の共通のイメージのタグの検査は、
# 出力が無いことを、何も見つからなかったことと取り違えないよう、取得の失敗として扱う
NO_OUTPUT = object()

# チェックの実行自体に失敗した項目の件数セルに入れる表記
FAILED_CELL = '取得失敗'


def decode_json_env(name: str, default: object) -> object:
    """環境変数からBase64エンコードされたJSONを取得してデコードする。

    環境変数が無いか、デコードした中身が空白だけのときは default を返す。
    戻り値は JSON の任意の値か default で、オブジェクトとは限らない。
    """
    encoded = os.environ.get(name, '')
    if not encoded:
        return default

    try:
        raw = base64.b64decode(encoded).decode('utf-8').strip()
    except Exception as e:
        print(ERROR_MESSAGES['DECODE_FAILED'].format(name=name, error=e), file=sys.stderr)
        sys.exit(1)

    if not raw:
        return default

    try:
        return json.loads(raw)
    except Exception as e:
        print(ERROR_MESSAGES['JSON_PARSE_FAILED'].format(name=name, error=e), file=sys.stderr)
        sys.exit(1)


def read_ci_image_tag(output: object) -> tuple:
    """CI の共通のイメージのタグの検査の出力から、(失敗の有無, `stale`, `invalid`, `errors`) を取り出す。

    並びが `null` か欠けていれば空にし、`null` の要素は除く。それ以外の形の違いは、
    検査の誤りを崩れた本文で隠さず、ほかの検査の結果の起票も止めないよう、
    この検査の取得の失敗として扱う。形が違えば、出力のほかの部分も信じずに捨てる。
    出力が無いとき (NO_OUTPUT) も、形の違いと同じく取得の失敗とする。空のオブジェクトは失敗にしない。
    `error` は `null` か欠けていれば偽とし、空白だけの理由は除く。サマリーと節が食い違わないよう、
    `error` が真か理由が 1 つでもあれば失敗とし、`error` が真で理由が 1 つも無いときは、
    理由が出ていない旨を `errors` に入れて返す。
    """
    def shape_error(message_key: str, **values) -> tuple:
        message = ERROR_MESSAGES[message_key].format(**values)
        print(message, file=sys.stderr)
        return True, [], [], [message]

    if output is NO_OUTPUT:
        return shape_error('CI_IMAGE_TAG_EMPTY')
    if not isinstance(output, dict):
        return shape_error('CI_IMAGE_TAG_NOT_OBJECT')
    error = output.get('error')
    if error is None:
        error = False
    if not isinstance(error, bool):
        return shape_error('CI_IMAGE_TAG_ERROR_NOT_BOOL')
    lists = []
    for key, item_type, expected in (
        ('stale', dict, 'オブジェクト'),
        ('invalid', dict, 'オブジェクト'),
        ('errors', str, '文字列'),
    ):
        items = output.get(key)
        if items is None:
            lists.append([])
            continue
        if not isinstance(items, list):
            return shape_error('CI_IMAGE_TAG_NOT_LIST', key=key)
        kept = [i for i in items if i is not None]
        if not all(isinstance(i, item_type) for i in kept):
            return shape_error('CI_IMAGE_TAG_ITEM_TYPE_INVALID', key=key, expected=expected)
        lists.append(kept)
    stale, invalid, errors = lists
    errors = [m for m in errors if m.strip()]
    if error and not errors:
        errors = [ERROR_MESSAGES['CI_IMAGE_TAG_NO_REASON']]
        print(errors[0], file=sys.stderr)
    return error or bool(errors), stale, invalid, errors


def format_package_list(packages: list) -> str:
    return ', '.join(f'`{p}`' for p in packages)


def build_detection_targets_section(
    critical_packages: list,
    high_packages: list,
    major_packages: list,
) -> str:
    """検出対象セクションを組み立てる。該当が0件の行は省略し、
    すべて0件ならセクションごと省略（空文字を返す）する。"""
    lines = []
    if critical_packages:
        lines.append(f'- **Critical**: {format_package_list(critical_packages)}')
    if high_packages:
        lines.append(f'- **High**: {format_package_list(high_packages)}')
    if major_packages:
        lines.append(f'- **major 更新あり**: {format_package_list(major_packages)}')

    if not lines:
        return ''

    return '\n## 検出対象\n\n' + '\n'.join(lines) + '\n'


def build_outdated_summary(count: int, major_count: int, failed: bool) -> str:
    if failed:
        return FAILED_CELL
    if count == 0:
        return '0'
    return f'{count}（うち major 更新 {major_count}）'


def build_nagiyu_section(packages: list, failed: bool) -> str:
    """`@nagiyu/*` の更新の節を組み立てる。該当が0件ならセクションごと省略する。

    0.x の間はマイナー版を上げる変更が壊れる変更になるため、壊れる更新かを添える。
    取得に失敗したときは、件数を出せないので節を省き、対応方針の行で失敗を伝える。
    """
    if failed or not packages:
        return ''

    lines = []
    for pkg in packages:
        mark = '壊れる更新' if pkg.get('breaking') else '壊れない更新'
        lines.append(f"- `{pkg.get('name')}`: {pkg.get('current')} → {pkg.get('latest')}（{mark}）")

    return '\n## @nagiyu/* の更新\n\n' + '\n'.join(lines) + '\n'


def build_toolchain_range_section(out_of_range: list, errors: list) -> str:
    """`@nagiyu/toolchain` の範囲の外の新しい版の節を組み立てる。

    該当も失敗も無ければセクションごと省略する。取得に失敗した道具があるときは、
    見つかった分だけを出したうえで、失敗の内容を添える（件数の不完全さを隠さないため）。
    """
    if not out_of_range and not errors:
        return ''

    lines = []
    for item in out_of_range:
        lines.append(
            f"- `{item.get('name')}`: 範囲 `{item.get('range')}` → latest {item.get('latest')}"
        )
    for message in errors:
        lines.append(f'- {FAILED_CELL}: {message}')

    return '\n## @nagiyu/toolchain の範囲の外の新しい版\n\n' + '\n'.join(lines) + '\n'


def build_toolchain_range_summary(count: int, failed: bool) -> str:
    return FAILED_CELL if failed else str(count)


def shown(value) -> str:
    """本文に出す値にする。値が無いときに `None` の文字を出さない。"""
    return '' if value is None else str(value)


def code_span(text: str) -> str:
    """Markdown のコード表記にする。

    中のバッククォートの並びで表記が閉じないよう、いちばん長い並びより 1 つ多い数で囲む。
    CommonMark は、中身が半角の空白だけでなければ、両端の半角の空白を 1 つずつ取り除いて表示する。
    そのため、中にバッククォートがあるときと、両端が半角の空白のときに挟む空白は見えず、
    囲みと中身の先頭・末尾のバッククォートがつながることと、中身の両端の空白が消えることを防げる。
    中身が半角の空白だけのときは取り除かれないので挟まない。空のときは、囲みがつながって
    コード表記にならないので、空白を 1 つ入れる。
    """
    if text.strip(' ') == '':
        return '` `' if text == '' else f'`{text}`'
    longest = max((len(run) for run in re.findall('`+', text)), default=0)
    fence = '`' * (longest + 1)
    pad = ' ' if longest > 0 or (text.startswith(' ') and text.endswith(' ')) else ''
    return f'{fence}{pad}{text}{pad}{fence}'


def build_ci_image_tag_section(stale: list, invalid: list, errors: list) -> str:
    """CI の共通のイメージの古いタグの節を組み立てる。

    該当も判定できない参照も失敗も無ければセクションごと省略する。
    `stale`・`invalid`・`errors` の `None` の要素は、呼び出し側で除いてから渡す。サマリーの件数は、
    `stale` と `invalid` から `None` を除いた並びで数えるので、節も同じ並びで組み立てて食い違わないようにする。
    `errors` も、本文に空の失敗の行を出さないよう、同じく除く。
    """
    if not stale and not invalid and not errors:
        return ''

    lines = []
    for item in stale:
        lines.append(
            f"- {code_span(shown(item.get('file')))}: {code_span('ci:' + shown(item.get('tag')))}"
            f" → v{shown(item.get('latest'))}"
        )
    for item in invalid:
        lines.append(
            f"- {code_span(shown(item.get('file')))}: {code_span('ci:' + shown(item.get('text')))}"
            f" を判定できません（{shown(item.get('reason'))}）"
        )
    for message in errors:
        lines.append(f'- {FAILED_CELL}: {shown(message)}')

    return '\n## CI の共通のイメージの古いタグ\n\n' + '\n'.join(lines) + '\n'


def build_ci_image_tag_summary(stale_count: int, invalid_count: int, failed: bool) -> str:
    """判定できない参照だけの週に、表が 0 で問題なしに見えないよう件数を添える。"""
    base = FAILED_CELL if failed else str(stale_count)
    if invalid_count > 0:
        return f'{base}（ほか判定できない参照 {invalid_count}）'
    return base


def count_cell(value: int, failed: bool) -> str:
    """取得に失敗したチェックの件数セルは 0 と区別できる表記にする。"""
    return FAILED_CELL if failed else str(value)


def build_policy_line(
    critical: int,
    high: int,
    failed_sources: list,
    toolchain_range_count: int = 0,
    ci_image_stale_count: int = 0,
    ci_image_invalid_count: int = 0,
) -> str:
    """対応方針の行を組み立てる。

    チェックが失敗しているときに「✅ 検出されていません」と出すと、取得失敗が
    健全な状態と区別できなくなる（サイレント失敗）ため、失敗を明示する。
    """
    lines = []
    if failed_sources:
        lines.append(
            '⚠️ 一部のチェックが実行に失敗しています（'
            + ', '.join(failed_sources)
            + '）。件数は不完全です。CI ログを確認してください。'
        )
    if critical > 0 or high > 0:
        lines.append('⚠️ Critical / High の脆弱性が検出されています。対応を推奨します。')
    elif not failed_sources:
        lines.append('✅ Critical / High の脆弱性は検出されていません。')
    if toolchain_range_count > 0:
        # 範囲を上げるかは人が決める。ここでは Issue を立てるところまでにする
        lines.append(
            '📌 `@nagiyu/toolchain` の範囲の外に新しい版が出ています。'
            '範囲を上げる Issue を、ラベルを付けずに nagiyu-platform に起票してください。'
            '同じ道具の Issue がもう開いていれば、立てません。'
        )
    if ci_image_stale_count > 0:
        lines.append(
            '📌 CI の共通のイメージに新しい版が出ています。'
            'workflow の、節に書いた箇所のタグを、節に書いた版に替えてください。'
            '替えるときは、docs/platform/specs/ci/ci-image-build.md の「手順」にある、'
            'イメージを使う側を替える項目に沿ってください。'
        )
    if ci_image_invalid_count > 0:
        lines.append(
            '📌 CI の共通のイメージのタグに、判定できない参照があります。'
            '節に書いた理由に沿って、参照を直すか、公開の結果を確かめてください。'
        )
    return '\n'.join(lines)


def main():
    audit = decode_json_env('AUDIT', {})
    outdated = decode_json_env('OUTDATED', {})
    duplicates = decode_json_env('DUPLICATES', {})
    inconsistency = decode_json_env('INCONSISTENCY', {})
    toolchain_range = decode_json_env('TOOLCHAIN_RANGE', {})

    audit_failed = bool(audit.get('error', False))
    outdated_failed = bool(outdated.get('error', False))
    failed_sources = []
    if audit_failed:
        failed_sources.append('npm audit')
    if outdated_failed:
        failed_sources.append('npm outdated')
    toolchain_range_failed = bool(toolchain_range.get('error', False))
    if toolchain_range_failed:
        failed_sources.append('@nagiyu/toolchain の範囲')
    toolchain_out_of_range = toolchain_range.get('outOfRange', [])
    ci_image_failed, ci_image_stale, ci_image_invalid, ci_image_errors = read_ci_image_tag(
        decode_json_env('CI_IMAGE_TAG', NO_OUTPUT)
    )
    if ci_image_failed:
        failed_sources.append('CI の共通のイメージのタグ')

    critical = audit.get('critical', 0)
    high = audit.get('high', 0)
    moderate = audit.get('moderate', 0)
    low = audit.get('low', 0)
    critical_packages = audit.get('criticalPackages', [])
    high_packages = audit.get('highPackages', [])

    outdated_count = outdated.get('count', 0)
    major_count = outdated.get('majorCount', 0)
    major_packages = outdated.get('majorPackages', [])

    duplicates_count = duplicates.get('count', 0)
    inconsistency_count = inconsistency.get('count', 0)

    next_date = os.environ.get('NEXT_DATE', '未定')
    create_time = os.environ.get(
        'CREATE_TIME',
        datetime.now(ZoneInfo('Asia/Tokyo')).strftime('%Y-%m-%d %H:%M JST'),
    )

    try:
        with open(TEMPLATE_PATH, 'r', encoding='utf-8') as f:
            template = f.read()
    except FileNotFoundError:
        print(ERROR_MESSAGES['TEMPLATE_NOT_FOUND'].format(path=TEMPLATE_PATH), file=sys.stderr)
        sys.exit(1)

    result = template
    result = result.replace('{{CREATE_TIME}}', create_time)
    result = result.replace('{{NEXT_DATE}}', next_date)
    result = result.replace('{{CRITICAL}}', count_cell(audit.get('critical', 0), audit_failed))
    result = result.replace('{{HIGH}}', count_cell(audit.get('high', 0), audit_failed))
    result = result.replace('{{MODERATE}}', count_cell(moderate, audit_failed))
    result = result.replace('{{LOW}}', count_cell(low, audit_failed))
    result = result.replace(
        '{{OUTDATED_SUMMARY}}',
        build_outdated_summary(outdated_count, major_count, outdated_failed),
    )
    result = result.replace('{{INCONSISTENCY_COUNT}}', str(inconsistency_count))
    result = result.replace('{{DUPLICATES_COUNT}}', str(duplicates_count))
    result = result.replace(
        '{{DETECTION_TARGETS_SECTION}}',
        build_detection_targets_section(
            critical_packages,
            high_packages,
            major_packages,
        ),
    )
    result = result.replace(
        '{{NAGIYU_SECTION}}',
        build_nagiyu_section(outdated.get('nagiyuPackages', []), outdated_failed),
    )
    result = result.replace(
        '{{TOOLCHAIN_RANGE_COUNT}}',
        build_toolchain_range_summary(len(toolchain_out_of_range), toolchain_range_failed),
    )
    result = result.replace(
        '{{TOOLCHAIN_RANGE_SECTION}}',
        build_toolchain_range_section(toolchain_out_of_range, toolchain_range.get('errors', [])),
    )
    result = result.replace(
        '{{CI_IMAGE_TAG_COUNT}}',
        build_ci_image_tag_summary(len(ci_image_stale), len(ci_image_invalid), ci_image_failed),
    )
    result = result.replace(
        '{{CI_IMAGE_TAG_SECTION}}',
        build_ci_image_tag_section(ci_image_stale, ci_image_invalid, ci_image_errors),
    )
    result = result.replace(
        '{{POLICY_LINE}}',
        build_policy_line(
            critical,
            high,
            failed_sources,
            len(toolchain_out_of_range),
            len(ci_image_stale),
            len(ci_image_invalid),
        ),
    )

    # テンプレート自身の末尾の改行をそのまま保つ
    print(result, end='')


if __name__ == '__main__':
    main()
