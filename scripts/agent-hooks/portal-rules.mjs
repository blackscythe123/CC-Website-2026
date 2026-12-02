#!/usr/bin/env node
// Portal rules gate (owner decision 2026-12-02, after PR #79 added AR/VR viewers without following the repo rules).
// Two uses:
//   1. Claude Code PreToolUse hook (.claude/settings.json): the first time an agent edits a vertical portal or the
//      shared UI in a session, that edit is stopped once and the rules below are shown. Later edits go through.
//   2. git pre-commit hook (.githooks/pre-commit, `--pre-commit`): when staged files touch a portal or the shared UI,
//      the portal guard test runs and the commit stops if a rule is broken. Works for every agent and every person.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execSync, spawnSync } from "node:child_process";

export const PORTAL_PATH = /^(apps\/(?!main-portal\/|cms-studio\/)[a-z0-9-]+-portal\/|apps\/vertical-portal-template\/|packages\/scrapbook-ui\/)/;

export const RULES = `SSN Coding Club: rules for vertical portals (CLAUDE.md §4 "A vertical's own custom features", AGENTS.md §11)

1. CMS sections come first, always. Events, projects, resources, About and every other section type are content
   in content/ edited in CMS Studio → Sections. Never hardcode them, and never let app code reorder, hide or break them.
2. A vertical's OWN feature (a demo, a game, a viewer) may be built in code, but ONLY inside that vertical's app
   (apps/<vertical>-portal/). Never change packages/, another vertical's app, the main site or the CMS for it
   unless the owner asked for it.
3. Home page: <VerticalPortalHome ... sections={getSections()} .../> stays first and unchanged. Never put anything
   before it, wrap it, filter its sections or edit src/lib/sections.ts. Own pages on own routes are fine.
4. Want the feature in the nav, movable and switchable by the Head? Declare it:
     apps/<portal>/custom-sections.json   { "type": "custom-<id>", "title": "Label" }   (read its $comment)
     apps/<portal>/src/custom-sections.tsx  export const CUSTOM_SECTIONS = { 'custom-<id>': <Feature/> }
     page.tsx: <VerticalPortalHome ... custom={CUSTOM_SECTIONS}/>   layout.tsx: <VerticalNavbar ... customTypes={...}/>
   Not declared = rendered after <VerticalPortalHome>, below every section, not in the nav. That is fine too.
5. Never reuse a CMS anchor id (section-<type>, section-blogs) for your own elements.
6. Check: node --test scripts/__tests__/portal-custom-features.test.mjs  and  pnpm run test:content  (CI runs both).`;

const ROOT = process.env.CLAUDE_PROJECT_DIR || path.resolve(import.meta.dirname, "../..");
const rel = (p) => path.relative(ROOT, path.resolve(ROOT, p)).split(path.sep).join("/");

function claudeHook() {
  let input = {};
  try { input = JSON.parse(fs.readFileSync(0, "utf8") || "{}"); } catch { return 0; }
  const files = [input.tool_input?.file_path, input.tool_input?.notebook_path].filter(Boolean).map(rel);
  if (!files.some((f) => PORTAL_PATH.test(f))) return 0;
  const marker = path.join(os.tmpdir(), `cc-portal-rules-${String(input.session_id || "session").replace(/[^a-zA-Z0-9-]/g, "")}`);
  if (fs.existsSync(marker)) return 0;
  fs.writeFileSync(marker, new Date().toISOString());
  process.stderr.write(`${RULES}\n\nRead these rules, then retry the edit if it follows them. (Shown once per session.)\n`);
  return 2; // stops this one edit and shows the rules to the agent
}

function preCommit() {
  const staged = execSync("git diff --cached --name-only --diff-filter=ACMR", { encoding: "utf8" }).split("\n").filter(Boolean);
  if (!staged.some((f) => PORTAL_PATH.test(f))) return 0;
  const run = spawnSync(process.execPath, ["--test", "scripts/__tests__/portal-custom-features.test.mjs"], { encoding: "utf8" });
  if (run.status === 0) return 0;
  process.stderr.write(`${run.stdout}\n${run.stderr}\n\nCommit stopped: a vertical portal rule is broken.\n\n${RULES}\n`);
  return 1;
}

if (path.basename(process.argv[1] || "") === "portal-rules.mjs") {
  process.exit(process.argv.includes("--pre-commit") ? preCommit() : claudeHook());
}
