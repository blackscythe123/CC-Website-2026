// Reads each app's last successful CI deploy from GitHub (used by scripts/find-deploy-bases.mjs).

/** Temporary GitHub failures worth retrying: server errors and rate limits. */
const RETRYABLE = (status) => status >= 500 || status === 429;

/**
 * fetch + JSON with retries for temporary errors (5xx, 429, network): up to `attempts` tries, waiting
 * 1 s, 2 s, 4 s between them. A permanent error (e.g. 404) fails at once. Throws if it never succeeds.
 */
export async function fetchJsonWithRetry(fetchFn, url, init = {}, { attempts = 4, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let lastError;
  for (let i = 0; i < attempts; i++) {
    if (i > 0) await sleep(1000 * 2 ** (i - 1));
    let res;
    try {
      res = await fetchFn(url, init);
    } catch (err) {
      lastError = err;
      continue;
    }
    if (res.ok) return res.json();
    lastError = new Error(`GitHub API ${res.status} for ${url}`);
    if (!RETRYABLE(res.status)) throw lastError;
  }
  throw lastError;
}

/**
 * For every app, the commit of its most recent successful "Deploy <app>" job on main (push or manual runs),
 * so each app is diffed against what is actually live for it. Apps never deployed by CI are left out.
 */
export async function findDeployBases({ gh, apps, currentRunId, workflow = "content-ci.yml", maxRuns = 60 }) {
  const bases = {};
  const pending = new Set(apps);
  const { workflow_runs: runs = [] } = await gh(`actions/workflows/${workflow}/runs?branch=main&per_page=${maxRuns}`);
  for (const run of runs) {
    if (pending.size === 0) break;
    if (run.event !== "push" && run.event !== "workflow_dispatch") continue;
    if (String(run.id) === String(currentRunId)) continue; // the current run
    // filter=latest returns each job's latest attempt, so a successful re-run counts
    const { jobs = [] } = await gh(`actions/runs/${run.id}/jobs?filter=latest&per_page=100`);
    for (const job of jobs) {
      const m = /^Deploy (.+)$/.exec(job.name || "");
      if (m && pending.has(m[1]) && job.conclusion === "success") {
        bases[m[1]] = run.head_sha;
        pending.delete(m[1]);
      }
    }
  }
  return bases;
}
