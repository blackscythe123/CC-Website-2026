// Usage (GitHub Actions): node scripts/find-deploy-bases.mjs <out.json>
// Env: GITHUB_TOKEN, GITHUB_REPOSITORY. Optional: WORKFLOW_FILE (default content-ci.yml).
//
// For every deployable app, finds the commit of its most recent *successful* "Deploy <app>" job
// on main, so each app is diffed against what is actually live for that app. A partially failed
// run no longer forces already-deployed apps to redeploy, and failed apps are still retried.
// Temporary GitHub API errors are retried (scripts/lib/deploy-bases.mjs) before failing safe.
import fs from "node:fs";
import { DEPLOYABLE_APPS } from "./lib/affected-apps.mjs";
import { fetchJsonWithRetry, findDeployBases } from "./lib/deploy-bases.mjs";

const [outFile = "deploy-bases.json"] = process.argv.slice(2);
const repo = process.env.GITHUB_REPOSITORY;
const token = process.env.GITHUB_TOKEN;
const workflow = process.env.WORKFLOW_FILE || "content-ci.yml";

const gh = (path) =>
  fetchJsonWithRetry(fetch, `https://api.github.com/repos/${repo}/${path}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
  });

let bases = {};
try {
  bases = await findDeployBases({ gh, apps: DEPLOYABLE_APPS, currentRunId: process.env.GITHUB_RUN_ID, workflow });
} catch (err) {
  // Fail safe: no bases means every app deploys (only after the retries above were used up)
  console.log(`[bases] Could not read deploy history (${err.message}); every app will deploy.`);
}

for (const app of DEPLOYABLE_APPS) {
  console.log(`[bases] ${app}: ${bases[app] ? bases[app].slice(0, 7) : "<never deployed by CI>"}`);
}
fs.writeFileSync(outFile, JSON.stringify(bases, null, 2));
