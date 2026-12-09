'use strict';

const ERROR_MESSAGES = {
  NO_PULL_REQUEST: 'Pull Request が無い起動のため、コメントの投稿をスキップします',
  DISPLAY_NAME_REQUIRED: 'display-name が指定されていません',
};

// 失敗扱いにしないのは、実行が不要だったか結果が中立のもの。cancelled / timed_out は失敗として扱う
const PASSING_CONCLUSIONS = ['success', 'skipped', 'neutral'];

const STATUS_EMOJI = {
  success: '✅',
  failure: '❌',
  cancelled: '⚠️',
  skipped: '⏭️',
};

/**
 * すべてのジョブが成功扱いかを返す。
 * @param {Array<{ conclusion: string | null }>} jobs
 * @returns {boolean}
 */
function isAllPassed(jobs) {
  return jobs.every((job) => PASSING_CONCLUSIONS.includes(job.conclusion));
}

/**
 * PR コメントの本文を組み立てる純粋関数。
 * @param {{
 *   displayName: string,
 *   runId: number | string,
 *   repoHtmlUrl: string,
 *   jobs: Array<{ name: string, conclusion: string | null }>,
 * }} params
 * @returns {{ body: string, passed: boolean }}
 */
function buildReport({ displayName, runId, repoHtmlUrl, jobs }) {
  const passed = isAllPassed(jobs);
  const icon = passed ? '✅' : '❌';
  const result = passed ? 'Passed' : 'Failed';

  let body = `## ${icon} [${displayName}] Verification ${result}\n\n`;
  body += '| Job | Status |\n';
  body += '|-----|--------|\n';

  for (const job of jobs) {
    const emoji = STATUS_EMOJI[job.conclusion] || '❓';
    body += `| ${job.name} | ${emoji} ${job.conclusion} |\n`;
  }

  body += `\n[View workflow run](${repoHtmlUrl}/actions/runs/${runId})`;

  return { body, passed };
}

/**
 * actions/github-script から呼ぶ入口。
 * 設定は env から受け取り、スクリプト文字列に入力を埋め込まない。
 * @param {{ github: any, context: any, core: any }} deps
 * @returns {Promise<void>}
 */
async function run({ github, context, core }) {
  const pullRequest = context.payload.pull_request;
  if (!pullRequest) {
    core.info(ERROR_MESSAGES.NO_PULL_REQUEST);
    return;
  }

  const displayName = process.env.REPORT_DISPLAY_NAME;
  if (!displayName) {
    throw new Error(ERROR_MESSAGES.DISPLAY_NAME_REQUIRED);
  }

  // needs を手で並べると、ジョブの追加や削除のたびに集計が実態とずれる。
  // 実行中の自ジョブ (報告ジョブ) は結果が未確定なので除く
  const allJobs = await github.paginate(github.rest.actions.listJobsForWorkflowRunAttempt, {
    owner: context.repo.owner,
    repo: context.repo.repo,
    run_id: context.runId,
    attempt_number: Number(process.env.GITHUB_RUN_ATTEMPT) || 1,
    per_page: 100,
  });
  const jobs = allJobs.filter((job) => job.status === 'completed');

  const { body } = buildReport({
    displayName,
    runId: context.runId,
    repoHtmlUrl: context.payload.repository.html_url,
    jobs,
  });

  await github.rest.issues.createComment({
    owner: context.repo.owner,
    repo: context.repo.repo,
    issue_number: pullRequest.number,
    body,
  });
}

module.exports = { run, buildReport };
