#!/usr/bin/env bash
# Claude Code on the web の Setup Script (パッケージ・テンプレートのリポジトリ用)。
# claude.ai の環境設定の Setup Script 欄に、この内容をそのまま貼る。
#
# 軽く保つため Node の導入だけを行い、apt と Playwright は使わない。
# パッケージのセッションで apt を走らせると、Ubuntu のパッケージの配布元が不調なとき、
# 要らない準備のせいでセッションの起動ごと失敗するため。
set -euo pipefail

# .node-version と同じメジャー版にする
NODE_MAJOR=26

# ベースイメージの Node (/opt/node22 など) は、ほかの用途のために触らない
NODE_DIR="/opt/node${NODE_MAJOR}"
NODE_BASE_URL="https://nodejs.org/dist/latest-v${NODE_MAJOR}.x"

installed_major=""
if [[ -x "${NODE_DIR}/bin/node" ]]; then
  installed_major="$("${NODE_DIR}/bin/node" -p 'process.versions.node.split(".")[0]')"
fi

if [[ "${installed_major}" != "${NODE_MAJOR}" ]]; then
  work_dir="$(mktemp -d)"
  trap 'rm -rf "${work_dir}"' EXIT

  # latest-v<メジャー>.x の中で最新の版を、チェックサムの一覧から決める
  curl -fsSL "${NODE_BASE_URL}/SHASUMS256.txt" -o "${work_dir}/SHASUMS256.txt"
  archive="$(awk '/ node-v[0-9.]+-linux-x64\.tar\.xz$/ {print $2}' "${work_dir}/SHASUMS256.txt")"
  if [[ -z "${archive}" ]]; then
    echo "Node ${NODE_MAJOR} の linux-x64 のアーカイブが、チェックサムの一覧に見つかりません" >&2
    exit 1
  fi
  curl -fsSL "${NODE_BASE_URL}/${archive}" -o "${work_dir}/${archive}"

  # 改ざんや壊れた取得のまま展開しないため、公式の一覧と突き合わせる
  (cd "${work_dir}" && grep " ${archive}\$" SHASUMS256.txt | sha256sum -c -)

  rm -rf "${NODE_DIR}"
  mkdir -p "${NODE_DIR}"
  tar -xJf "${work_dir}/${archive}" -C "${NODE_DIR}" --strip-components=1
fi

# Claude Code の Bash は起動時に ~/.bashrc を読んだ PATH を使う。
# ベースイメージは /opt/node22/bin が先にあるため、末尾に足して Node 26 を既定にする。
marker="# nagiyu: Node ${NODE_MAJOR} を既定にする"
if ! grep -qxF "${marker}" "${HOME}/.bashrc" 2>/dev/null; then
  {
    echo ""
    echo "${marker}"
    echo "export PATH=\"${NODE_DIR}/bin:\$PATH\""
  } >> "${HOME}/.bashrc"
fi

"${NODE_DIR}/bin/node" -v

# 中身を変えずにキャッシュを作り直したいとき (Node のメジャー内の最新や apt を取り直す) に日付を変える。
# 画面の側だけで変えると正本とずれるので、正本で変えてから貼る。
# cache-bust 2026-12-13
