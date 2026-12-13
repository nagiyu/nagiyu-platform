#!/usr/bin/env bash
# Claude Code on the web の Setup Script (サービスのリポジトリ用)。
# claude.ai の環境設定の Setup Script 欄に、この内容をそのまま貼る。
#
# 貼る前に、次の 2 つの印を AWS のアクセスキーに置き換える。
# 鍵を正本に書かないためで、環境変数から読む形はうまく動かなかったため使わない。
#   __NAGIYU_CLAUDE_KEY_ID__      アクセスキー ID
#   __NAGIYU_CLAUDE_KEY_SECRET__  シークレットアクセスキー
# 置き換えた状態で正本へ戻さない。
#
# Node 26 + Playwright の Chromium + 日本語フォントの固定 + AWS CLI とプロファイルを入れる。
# セッションの中で Node や AWS の準備をすると、自動の権限の判定に止められて作業が止まるため、
# 環境の側で入れておく。
set -euo pipefail

NAGIYU_CLAUDE_KEY_ID='__NAGIYU_CLAUDE_KEY_ID__'
NAGIYU_CLAUDE_KEY_SECRET='__NAGIYU_CLAUDE_KEY_SECRET__'

# .node-version と同じメジャー版にする
NODE_MAJOR=26
# ルートの package.json の @playwright/test と同じ版にする
PLAYWRIGHT_VERSION=1.66.0

# 置き換え忘れを、壊れた credentials として後から気づくのではなく、ここで止める。
# 鍵を扱う行のあいだは、xtrace を有効にしても出力に鍵が残らないよう切っておく。
set +x
if [[ -z "${NAGIYU_CLAUDE_KEY_ID}" || "${NAGIYU_CLAUDE_KEY_ID}" == __* ||
      -z "${NAGIYU_CLAUDE_KEY_SECRET}" || "${NAGIYU_CLAUDE_KEY_SECRET}" == __* ]]; then
  echo "AWS のアクセスキーの印が置き換えられていません。貼る前に、先頭の 2 つの印を鍵に置き換えてください" >&2
  exit 1
fi

work_dir="$(mktemp -d)"
trap 'rm -rf "${work_dir}"' EXIT

# ベースイメージの Node (/opt/node22 など) は、ほかの用途のために触らない
NODE_DIR="/opt/node${NODE_MAJOR}"
NODE_BASE_URL="https://nodejs.org/dist/latest-v${NODE_MAJOR}.x"

installed_major=""
if [[ -x "${NODE_DIR}/bin/node" ]]; then
  installed_major="$("${NODE_DIR}/bin/node" -p 'process.versions.node.split(".")[0]')"
fi

if [[ "${installed_major}" != "${NODE_MAJOR}" ]]; then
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

# Claude Code の Bash ツールの PATH は、ログインシェルで読んだ設定を取り込まず、~/.local/bin が /opt/node22/bin より前にある。
# そこに Node のコマンドへのリンクを置いて、Bash ツールの既定を Node 26 にする。
# /usr/local/bin は /opt/node22/bin より後ろにあるため使えない。
# 今の版に無いコマンドのリンクは、古い版を指したまま残らないよう消す。
mkdir -p "${HOME}/.local/bin"
for cmd in node npm npx corepack; do
  link="${HOME}/.local/bin/${cmd}"
  if [[ -e "${NODE_DIR}/bin/${cmd}" ]]; then
    ln -sfn "${NODE_DIR}/bin/${cmd}" "${link}"
  elif [[ -L "${link}" ]]; then
    rm -f "${link}"
  fi
done

# bash -lc などのログインシェルでも Node 26 を既定にする。
# /etc/profile.d が /opt/node22/bin を PATH の先頭に足すため、そのあとに読む ~/.bashrc で Node 26 を前に出す。
# ベースイメージの ~/.bashrc は、対話でないシェルでは冒頭の `[ -z "$PS1" ] && return` で抜けるので、
# 末尾ではなく先頭に置く。印の行と直後の PATH の行を、どこにあっても取り除いてから先頭に入れ直し、何度走っても 1 つに保つ。
bashrc="${HOME}/.bashrc"
marker="# nagiyu: Node ${NODE_MAJOR} を既定にする"
touch "${bashrc}"
bashrc_rest="$(awk -v marker="${marker}" 'skip { skip = 0; next } $0 == marker { skip = 1; next } { print }' "${bashrc}")"
{
  echo "${marker}"
  echo "export PATH=\"${NODE_DIR}/bin:\$PATH\""
  printf '%s\n' "${bashrc_rest}"
} > "${bashrc}"
export PATH="${NODE_DIR}/bin:${PATH}"

# 配布元のリリース情報が変わっていると、確認を求めて apt-get update が止まるため、変わったものとして受け入れる
apt-get update --allow-releaseinfo-change

# ベースイメージが global に持つ別の版の Playwright を呼ばないよう、版を指定する。
# PLAYWRIGHT_BROWSERS_PATH はベースイメージの値のまま変えない (入っているブラウザを使えなくなるため)。
npx --yes "playwright@${PLAYWRIGHT_VERSION}" install --with-deps chromium

# Playwright の --with-deps が入れる WenQuanYi Zen Hei と IPA ゴシックがあると、
# lang="ja" の無いページや Noto を入れただけの状態では、日本語が中国語フォントで描かれる。
# 撮影する画面の画像がどのセッションでも同じになるよう、Noto Sans CJK JP に固定し、この 2 つを除外する。
apt-get install -y --no-install-recommends fonts-noto-cjk
cat > /etc/fonts/local.conf <<'FONTCONF'
<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "fonts.dtd">
<fontconfig>
  <match target="pattern">
    <test name="lang" compare="contains"><string>ja</string></test>
    <test name="family"><string>sans-serif</string></test>
    <edit name="family" mode="prepend"><string>Noto Sans CJK JP</string></edit>
  </match>
  <match target="pattern">
    <test name="lang" compare="contains"><string>ja</string></test>
    <test name="family"><string>serif</string></test>
    <edit name="family" mode="prepend"><string>Noto Serif CJK JP</string></edit>
  </match>
  <match target="pattern">
    <test name="lang" compare="contains"><string>ja</string></test>
    <test name="family"><string>monospace</string></test>
    <edit name="family" mode="prepend"><string>Noto Sans Mono CJK JP</string></edit>
  </match>
  <selectfont>
    <rejectfont>
      <glob>/usr/share/fonts/truetype/wqy/*</glob>
      <glob>/usr/share/fonts/opentype/ipafont-gothic/*</glob>
      <glob>/usr/share/fonts/truetype/fonts-japanese-gothic.ttf</glob>
    </rejectfont>
  </selectfont>
</fontconfig>
FONTCONF
fc-cache -f

if ! command -v aws >/dev/null 2>&1; then
  curl -fsSL "https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip" -o "${work_dir}/awscliv2.zip"
  unzip -q "${work_dir}/awscliv2.zip" -d "${work_dir}"
  "${work_dir}/aws/install" --update
fi

# プロファイルは名前つきだけにし、[default] は作らない。
# 付け忘れた呼び出しが、既定の権限で通らず AccessDenied になるようにするため。
mkdir -p "${HOME}/.aws"
chmod 700 "${HOME}/.aws"
umask 077
cat > "${HOME}/.aws/credentials" <<CREDENTIALS
[nagiyu-claude-key]
aws_access_key_id = ${NAGIYU_CLAUDE_KEY_ID}
aws_secret_access_key = ${NAGIYU_CLAUDE_KEY_SECRET}
CREDENTIALS
chmod 600 "${HOME}/.aws/credentials"
cat > "${HOME}/.aws/config" <<'CONFIG'
[profile nagiyu-prod]
role_arn = arn:aws:iam::166562222746:role/nagiyu-claude
source_profile = nagiyu-claude-key
role_session_name = claude-code-web
region = us-east-1

[profile nagiyu-dev]
role_arn = arn:aws:iam::253388243634:role/nagiyu-claude
source_profile = nagiyu-claude-key
role_session_name = claude-code-web
region = us-east-1
CONFIG
chmod 600 "${HOME}/.aws/config"

# 中身を変えずにキャッシュを作り直したいとき (Node のメジャー内の最新や apt を取り直す) に日付を変える。
# 画面の側だけで変えると正本とずれるので、正本で変えてから貼る。
# cache-bust 2026-12-13
