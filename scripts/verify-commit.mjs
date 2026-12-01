import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { pathToFileURL } from "node:url";

// ---------------------------------------------------------------------------
// Modes
//   verify-commit.mjs <msg-file>      git commit-msg hook
//   verify-commit.mjs --range a..b    every non-merge commit in a range (CI)
//   verify-commit.mjs                 HEAD only
// ---------------------------------------------------------------------------

class PolicyError extends Error {
  constructor(lines) {
    super(lines[0]);
    this.lines = lines;
  }
}

function fail(...msgs) {
  throw new PolicyError(msgs);
}

// AI names and assistant blacklist (applies to every trailer line)
const aiNamePatterns = [
  /\bclaude\b/i,
  /\bchatgpt\b/i,
  /\bantigravity\b/i,
  /\bcopilot\b/i,
  /\bgemini\b/i,
  /\bopenai\b/i,
  /\banthropic\b/i,
  /\bai\s+assistant\b/i,
  /\bbot\b/i,
];

function findAiName(text) {
  return aiNamePatterns.find((p) => p.test(text));
}

// Subjects may legitimately mention article slugs/titles ("discord-bot", "Gemini API basics"),
// so only explicit attribution phrasing is rejected there.
const subjectAttributionRegex =
  /\b(generated|written|created|authored|co-?authored|assisted|made|produced)\s+(by|with|using|via)\s+(an?\s+)?(ai|claude|chatgpt|gpt[-\w]*|copilot|gemini|antigravity|openai|anthropic|llm)\b/i;

function hasSubjectAttribution(subject) {
  return subjectAttributionRegex.test(subject) || subject.includes("\u{1F916}");
}

const ALLOWED_TAGS = ["feat", "fix", "chore", "docs", "refactor", "style", "test", "security", "draft"];
const tagPattern = new RegExp(`^(${ALLOWED_TAGS.join("|")})(\\([a-z0-9_.-]+\\))?: \\S`);
const MAX_WORDS = 24; // "under 25 words"

// Trailer formats
const GH_USER = "[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}";
const coAuthorRegex = /^Co-authored-by:\s+([^<]+?)\s+<([^>]+)>$/i;
// Written by CMS Studio's approveAndMergePR squash merge (apps/cms-studio/src/lib/github.ts).
// These are the ONLY trailers allowed to carry a users.noreply.github.com address.
const cmsAuthoredRegex = new RegExp(`^Authored-by: @(${GH_USER}) <\\1@users\\.noreply\\.github\\.com>$`);
const cmsApprovedRegex = new RegExp(
  `^Approved-by: @(${GH_USER}) <\\1@users\\.noreply\\.github\\.com> \\((superadmin|vertical_head|deputy)\\)$`
);
// A Superadmin (anywhere) or the vertical's Head publishing their own work, with no second reviewer.
const cmsSelfPublishedRegex = new RegExp(
  `^Self-published-by: @(${GH_USER}) <\\1@users\\.noreply\\.github\\.com> \\((superadmin|vertical_head)\\)$`
);
// A portal-section change (events, projects, leaderboard, people, ...) published from the CMS Sections screen
// by someone allowed to edit that section (docs/designs/vertical-sections.md).
const cmsSectionEditedRegex = new RegExp(
  `^(?:Published|Section-edited)-by: @(${GH_USER}) <\\1@users\\.noreply\\.github\\.com> \\((superadmin|vertical_head|pr_head|office_bearer|editor)\\)$`
);
// Studio squash subjects: feat (publish/edit/track), chore (unpublish, remove track) — see buildMergeSubject.
const cmsSubjectRegex = /^(?:feat|chore)\([a-z0-9-]+\):\s+.+\s\(#\d+\)$/;
const trailerLikeRegex = /^[A-Za-z][A-Za-z-]*-by:/i;
const validEmailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

function validateTrailer(line) {
  // Studio trailers name a club member by GitHub login (strict format, noreply address, role). A login can
  // legitimately contain words like "bot" or "gemini" (e.g. tech-bot-dev), so these are not scanned for AI names;
  // they are only accepted as a full Studio set on a Studio merge subject (checked by the caller).
  if (cmsAuthoredRegex.test(line) || cmsApprovedRegex.test(line) || cmsSelfPublishedRegex.test(line) || cmsSectionEditedRegex.test(line)) {
    return "cms";
  }

  // AI attribution is never allowed in any other trailer (name, username or email domain)
  const aiHit = findAiName(line);
  if (aiHit) {
    fail(`AI assistants cannot be credited in commit trailers (${aiHit}). Only real human collaborators are permitted.`, `Invalid line: "${line}"`);
  }

  const match = line.match(coAuthorRegex);
  if (!match) {
    fail(
      "Commit messages must be single-line under 25 words, with optional Co-authored-by trailers.",
      `Invalid line: "${line}"`,
      "Expected format: 'Co-authored-by: Full Name <user@actual-email.com>'"
    );
  }

  const email = match[2].trim().toLowerCase();

  if (!validEmailRegex.test(email)) {
    fail(`Invalid email format in co-author trailer: "${email}"`);
  }

  // Strictly block no-reply and bot email addresses for co-authors
  const isNoReply =
    email.includes("noreply") ||
    email.includes("no-reply") ||
    email.includes("users.noreply.github.com") ||
    email.includes("bot@");

  if (isNoReply) {
    fail(
      `Co-author email "${email}" is a no-reply/bot address.`,
      "Genuine human co-authors MUST use their actual personal or institutional email address."
    );
  }
  return "coauthor";
}

/**
 * Validate one commit message. Throws PolicyError on violation, returns a summary string.
 * isMerge: caller knows the commit has 2+ parents.
 */
function checkMessage(rawMsg, { hookMode = false, isMerge = false, rangeMode = false, webMerge = false } = {}) {
  // In hook mode the file still contains git's template comments ('#' lines) and,
  // for `git commit -v`, a scissors line followed by the diff. Git strips these
  // itself, so they are not part of the commit and must not be validated.
  let rawLines = rawMsg.replace(/\r\n/g, "\n").split("\n");
  if (hookMode) {
    const scissors = rawLines.findIndex((l) => /^# -+ >8 -+$/.test(l));
    if (scissors !== -1) rawLines = rawLines.slice(0, scissors);
    rawLines = rawLines.filter((l) => !l.startsWith("#"));
  }
  const commitMsg = rawLines.join("\n").trim();

  const lines = commitMsg.split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) fail("Empty commit message.");

  const firstLine = lines[0];
  // A merge GitHub itself wrote on its website (committer "GitHub <noreply@github.com>", see the range loop)
  // carries generated lines: the "* commit" list, a "---------" rule and Co-authored-by with GitHub noreply
  // addresses. Those are dropped here; AI names are still refused in them, and every other rule still applies.
  const bodyLines = lines.slice(1).filter((l) => {
    if (!webMerge) return true;
    if (/^\* /.test(l) || /^-{3,}$/.test(l)) return false;
    if (/^Co-authored-by: .+ <[^>]+@users\.noreply\.github\.com>$/i.test(l)) {
      const aiHit = findAiName(l);
      if (aiHit) fail(`AI assistants cannot be credited in commit trailers (${aiHit}).`, `Invalid line: "${l}"`);
      return false;
    }
    return true;
  });

  const hookMerge =
    hookMode &&
    (firstLine.startsWith("Merge branch ") ||
      firstLine.startsWith("Merge pull request ") ||
      firstLine.startsWith("Merge remote-tracking branch "));

  // In range (CI) mode a subject alone never earns an exemption: autosquash commits must be
  // squashed before merging, and a revert is only exempt when git generated its body.
  if (rangeMode && !isMerge && (firstLine.startsWith("fixup! ") || firstLine.startsWith("squash! "))) {
    fail("fixup!/squash! commits are not allowed in a pull request. Squash them before pushing.", `Message: "${firstLine}"`);
  }
  const genuineRevert =
    firstLine.startsWith('Revert "') &&
    (!rangeMode || bodyLines.some((l) => /^This reverts commit [0-9a-f]{7,40}/.test(l)));

  const exemptKind =
    isMerge || hookMerge
      ? "merge"
      : genuineRevert
      ? "revert"
      : firstLine.startsWith("fixup! ") || firstLine.startsWith("squash! ")
      ? "autosquash"
      : null;

  if (exemptKind) {
    // Generated bodies (conflict lists, "This reverts commit ...") are free text,
    // but any attribution trailer they carry must still pass the policy.
    for (const line of bodyLines) {
      if (trailerLikeRegex.test(line)) validateTrailer(line);
    }
    return `(${exemptKind} commit): "${firstLine}"`;
  }

  let coAuthorCount = 0;
  let cmsAuthored = 0;
  let cmsApproved = 0;
  let cmsSelfPublished = 0;
  let cmsSectionEdited = 0;
  for (const line of bodyLines) {
    const kind = validateTrailer(line);
    if (kind === "coauthor") coAuthorCount++;
    else if (cmsAuthoredRegex.test(line)) cmsAuthored++;
    else if (cmsApprovedRegex.test(line)) cmsApproved++;
    else if (cmsSelfPublishedRegex.test(line)) cmsSelfPublished++;
    else if (cmsSectionEditedRegex.test(line)) cmsSectionEdited++;
  }

  // A CMS Studio squash merge carries exactly one Authored-by and exactly one of Approved-by,
  // Self-published-by or Published-by.
  const isCmsMerge =
    cmsAuthored === 1 && cmsApproved + cmsSelfPublished + cmsSectionEdited === 1 && cmsSubjectRegex.test(firstLine);
  if (!isCmsMerge && cmsAuthored + cmsApproved + cmsSelfPublished + cmsSectionEdited > 0) {
    fail(
      "CMS Studio trailers must come as a set: one Authored-by plus exactly one Approved-by, Self-published-by or Published-by, on a Studio merge subject.",
      `Message: "${firstLine}"`
    );
  }

  if (!isCmsMerge && hasSubjectAttribution(firstLine)) {
    fail("Subject line MUST NOT contain AI attribution.", `Message: "${firstLine}"`);
  }

  const words = firstLine.split(/\s+/).filter(Boolean);
  if (words.length > MAX_WORDS) {
    fail(`Subject line must be under 25 words (found ${words.length} words).`, `Message: "${firstLine}"`);
  }

  if (!tagPattern.test(firstLine)) {
    fail(
      "Subject line MUST follow the pattern: <tag>: <short message>",
      `Allowed tags: ${ALLOWED_TAGS.join(", ")}`,
      "Examples: 'feat(portal): add interactive terminal', 'fix(roles): update quorum logic'",
      `Got: "${firstLine}"`
    );
  }

  return `(${words.length} words${coAuthorCount > 0 ? `, ${coAuthorCount} human co-author(s)` : ""}${
    isCmsMerge ? ", CMS Studio merge" : ""
  }): "${firstLine}"`;
}

function git(args) {
  return execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

function report(err) {
  if (err instanceof PolicyError) {
    console.error("❌ Commit Message Policy Violation:");
    for (const m of err.lines) console.error(`   ${m}`);
  } else {
    console.error("❌ Could not verify commit message:", err);
  }
}

function main(argv) {
  const rangeIdx = argv.indexOf("--range");
  if (rangeIdx !== -1) {
    const range = argv[rangeIdx + 1];
    if (!range || range.startsWith("--")) {
      console.error("❌ --range requires a value like <base>..<head>");
      return 1;
    }
    let out;
    try {
      out = git(["log", "--format=%H%x00%P%x00%cn%x00%ce%x00%B%x01", range]);
    } catch (err) {
      console.error(`❌ Could not read commit range "${range}":`, err.message);
      return 1;
    }
    const commits = out
      .split("\x01")
      .map((c) => c.replace(/^\n/, ""))
      .filter((c) => c.trim());
    let failed = 0;
    let checked = 0;
    for (const c of commits) {
      const [sha, parents, committerName, committerEmail, ...rest] = c.split("\x00");
      const webMerge = committerName === "GitHub" && committerEmail === "noreply@github.com";
      const parentCount = parents.trim() ? parents.trim().split(/\s+/).length : 0;
      if (parentCount >= 2) {
        console.log(`⏭️  ${sha.slice(0, 7)} merge commit skipped`);
        continue;
      }
      checked++;
      try {
        console.log(`✅ ${sha.slice(0, 7)} ${checkMessage(rest.join("\x00"), { rangeMode: true, webMerge })}`);
      } catch (err) {
        failed++;
        console.error(`Commit ${sha}:`);
        report(err);
      }
    }
    console.log(`Checked ${checked} commit(s) in ${range}; ${failed} violation(s).`);
    return failed ? 1 : 0;
  }

  const msgFile = argv.find((a) => !a.startsWith("--"));
  const hookMode = Boolean(msgFile && fs.existsSync(msgFile));
  let rawMsg;
  let isMerge = false;
  try {
    if (hookMode) {
      rawMsg = fs.readFileSync(msgFile, "utf8");
    } else {
      rawMsg = git(["log", "-1", "--pretty=%B"]);
      const parents = git(["log", "-1", "--pretty=%P"]).trim();
      isMerge = parents.split(/\s+/).filter(Boolean).length >= 2;
    }
  } catch (err) {
    console.error("❌ Could not read commit message:", err.message);
    return 1;
  }
  try {
    console.log(`✅ Commit message verified ${checkMessage(rawMsg, { hookMode, isMerge })}`);
    return 0;
  } catch (err) {
    report(err);
    return 1;
  }
}

export { checkMessage };

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(main(process.argv.slice(2)));
}
