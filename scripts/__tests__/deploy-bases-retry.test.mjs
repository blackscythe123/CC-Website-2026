// Bug (#73's run, 2026-12-01): one GitHub API 502 while reading deploy history made CI redeploy all 9 sites.
// Temporary GitHub errors are now retried before falling back to "deploy everything".
import test from "node:test";
import assert from "node:assert/strict";
import { fetchJsonWithRetry, findDeployBases } from "../lib/deploy-bases.mjs";

const ok = (body) => ({ ok: true, status: 200, json: async () => body });
const fail = (status) => ({ ok: false, status, json: async () => ({}) });
const noSleep = async () => {};

test("a_temporary_github_error_is_retried_and_does_not_redeploy_every_site", async () => {
  const replies = [fail(502), fail(503), ok({ fine: true })];
  let calls = 0;
  const body = await fetchJsonWithRetry(async () => replies[calls++], "u", {}, { sleep: noSleep });
  assert.deepEqual(body, { fine: true });
  assert.equal(calls, 3);
});

test("a_permanent_error_is_not_retried_and_a_lasting_outage_still_fails_safe", async () => {
  let calls = 0;
  await assert.rejects(fetchJsonWithRetry(async () => (calls++, fail(404)), "u", {}, { sleep: noSleep }), /404/);
  assert.equal(calls, 1);
  calls = 0;
  await assert.rejects(fetchJsonWithRetry(async () => (calls++, fail(502)), "u", {}, { sleep: noSleep }), /502/);
  assert.equal(calls, 4);
  calls = 0;
  const network = async () => { calls++; throw new Error("socket hang up"); };
  await assert.rejects(fetchJsonWithRetry(network, "u", {}, { sleep: noSleep }), /socket hang up/);
  assert.equal(calls, 4);
});

test("each_app_is_diffed_against_its_own_last_successful_deploy", async () => {
  const runs = { workflow_runs: [
    { id: 3, event: "push", head_sha: "ccc" },
    { id: 2, event: "pull_request", head_sha: "pr" },
    { id: 1, event: "push", head_sha: "aaa" },
  ] };
  const jobs = {
    3: { jobs: [{ name: "Deploy cms-studio", conclusion: "success" }, { name: "Deploy cp-portal", conclusion: "failure" }] },
    1: { jobs: [{ name: "Deploy cp-portal", conclusion: "success" }, { name: "Deploy cms-studio", conclusion: "success" }] },
  };
  const gh = async (p) => (p.startsWith("actions/workflows/") ? runs : jobs[Number(/runs\/(\d+)\/jobs/.exec(p)[1])]);
  const bases = await findDeployBases({ gh, apps: ["cms-studio", "cp-portal", "oss-portal"], currentRunId: "9" });
  assert.deepEqual(bases, { "cms-studio": "ccc", "cp-portal": "aaa" });
});
