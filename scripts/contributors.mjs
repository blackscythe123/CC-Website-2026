#!/usr/bin/env node
// The README's contributor table, in the all-contributors format (https://allcontributors.org).
//
//   node scripts/contributors.mjs            redraw the README table from .all-contributorsrc
//   node scripts/contributors.mjs --refresh  also add new GitHub contributors and the kinds of work they did
//                                            (needs GITHUB_TOKEN or a signed-in gh, and full git history)
//   node scripts/contributors.mjs --check    exit 1 if the README is out of date (CI)
//
// Kinds of work come from the files each person's commits touched and the pull requests they reviewed.
// Anything added by hand to .all-contributorsrc (design, ideas, mentoring...) is kept on refresh.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const root = path.resolve(import.meta.dirname, "..");
const RC = path.join(root, ".all-contributorsrc");
const README = path.join(root, "README.md");

export const TYPES = {
  code: { emoji: "💻", title: "Code", link: "commits" },
  content: { emoji: "🖋", title: "Content", link: "anchor" },
  doc: { emoji: "📖", title: "Documentation", link: "commits" },
  test: { emoji: "⚠️", title: "Tests", link: "commits" },
  infra: { emoji: "🚇", title: "Infrastructure", link: "anchor" },
  design: { emoji: "🎨", title: "Design", link: "anchor" },
  review: { emoji: "👀", title: "Reviewed Pull Requests", link: "reviews" },
  maintenance: { emoji: "🚧", title: "Maintenance", link: "anchor" },
  projectManagement: { emoji: "📆", title: "Project Management", link: "anchor" },
  ideas: { emoji: "🤔", title: "Ideas, Planning, & Feedback", link: "anchor" },
  mentoring: { emoji: "🧑‍🏫", title: "Mentoring", link: "anchor" },
  bug: { emoji: "🐛", title: "Bug reports", link: "issues" },
};
const ORDER = Object.keys(TYPES);

/** The kind of work a changed file counts as, or null for files that don't say much (lockfiles). */
export function kindOfPath(p) {
  if (p === "pnpm-lock.yaml" || p.endsWith("package.json")) return null;
  if (/(^|\/)(__tests__|tests?)\/|\.test\.[cm]?[jt]sx?$/.test(p)) return "test";
  if (p.startsWith("content/") || p.startsWith("apps/main-portal/public/uploads/")) return "content";
  if (p.startsWith(".github/") || p.startsWith("scripts/")) return "infra";
  if (p.startsWith("docs/") || /^[^/]+\.md$/.test(p)) return "doc";
  if (/\.(css|svg|png|jpe?g|webp|gif|glb)$/.test(p)) return "design";
  if (p.startsWith("apps/") || p.startsWith("packages/")) return "code";
  return null;
}

export function sortKinds(kinds) {
  return [...new Set(kinds)].filter((k) => TYPES[k]).sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
}

function badgeLink(c, kind, repo) {
  const t = TYPES[kind];
  const base = `https://github.com/${repo}`;
  if (t.link === "commits") return `${base}/commits?author=${c.login}`;
  if (t.link === "reviews") return `${base}/pulls?q=is%3Apr+reviewed-by%3A${c.login}`;
  if (t.link === "issues") return `${base}/issues?q=author%3A${c.login}`;
  return `#${kind}-${c.login}`;
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The table between the ALL-CONTRIBUTORS-LIST markers, laid out like the all-contributors tool. */
export function renderTable(rc) {
  const repo = `${rc.projectOwner}/${rc.projectName}`;
  const per = rc.contributorsPerLine || 7;
  const width = `${(100 / per).toFixed(2)}%`;
  const rows = [];
  for (let i = 0; i < rc.contributors.length; i += per) {
    const cells = rc.contributors.slice(i, i + per).map((c) => {
      const badges = sortKinds(c.contributions)
        .map((k) => `<a href="${badgeLink(c, k, repo)}" title="${TYPES[k].title}">${TYPES[k].emoji}</a>`)
        .join(" ");
      return (
        `      <td align="center" valign="top" width="${width}"><a href="${esc(c.profile)}">` +
        `<img src="${esc(c.avatar_url)}?s=${rc.imageSize}" width="${rc.imageSize}px;" alt="${esc(c.name)}"/>` +
        `<br /><sub><b>${esc(c.name)}</b></sub></a><br />${badges}</td>`
      );
    });
    rows.push(`    <tr>\n${cells.join("\n")}\n    </tr>`);
  }
  return [
    "<!-- prettier-ignore-start -->",
    "<!-- markdownlint-disable -->",
    "<table>",
    "  <tbody>",
    ...rows,
    "  </tbody>",
    "</table>",
    "",
    "<!-- markdownlint-restore -->",
    "<!-- prettier-ignore-end -->",
  ].join("\n");
}

export function renderBadge(rc) {
  return `[![All Contributors](https://img.shields.io/badge/all_contributors-${rc.contributors.length}-orange.svg?style=flat-square)](#contributors)`;
}

function replaceBetween(text, start, end, body) {
  const a = text.indexOf(start);
  const b = text.indexOf(end);
  if (a === -1 || b === -1 || b < a) throw new Error(`README is missing the ${start} / ${end} markers`);
  return `${text.slice(0, a + start.length)}\n${body}\n${text.slice(b)}`;
}

export function renderReadme(readme, rc) {
  const eol = readme.includes("\r\n") ? "\r\n" : "\n";
  let out = readme.replace(/\r\n/g, "\n");
  out = replaceBetween(out, "<!-- ALL-CONTRIBUTORS-BADGE:START - Do not remove or modify this section -->", "<!-- ALL-CONTRIBUTORS-BADGE:END -->", renderBadge(rc));
  out = replaceBetween(out, "<!-- ALL-CONTRIBUTORS-LIST:START - Do not remove or modify this section -->", "<!-- ALL-CONTRIBUTORS-LIST:END -->", renderTable(rc));
  return out.replace(/\n/g, eol);
}

// ---------------------------------------------------------------------------- refresh from GitHub

function token() {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN;
  return execFileSync("gh", ["auth", "token"], { encoding: "utf8" }).trim();
}

async function gh(pathAndQuery) {
  const res = await fetch(`https://api.github.com/${pathAndQuery}`, {
    headers: { Authorization: `Bearer ${token()}`, Accept: "application/vnd.github+json", "User-Agent": "cc-contributors" },
  });
  if (!res.ok) throw new Error(`GitHub ${res.status} for ${pathAndQuery}`);
  return res.json();
}

async function all(pathAndQuery) {
  const out = [];
  for (let page = 1; page < 50; page++) {
    const sep = pathAndQuery.includes("?") ? "&" : "?";
    const batch = await gh(`${pathAndQuery}${sep}per_page=100&page=${page}`);
    out.push(...batch);
    if (batch.length < 100) break;
  }
  return out;
}

function filesOf(sha) {
  try {
    return execFileSync("git", ["show", "--name-only", "--format=", sha], { cwd: root, encoding: "utf8" }).split("\n").filter(Boolean);
  } catch {
    return []; // not in this clone (shallow history)
  }
}

async function refresh(rc) {
  const repo = `${rc.projectOwner}/${rc.projectName}`;
  const people = (await all(`repos/${repo}/contributors`)).filter((p) => p.type === "User");
  const known = new Map(rc.contributors.map((c) => [c.login.toLowerCase(), c]));
  const next = [];
  for (const p of people) {
    const old = known.get(p.login.toLowerCase());
    const user = await gh(`users/${p.login}`);
    const kinds = new Set(old?.contributions ?? []);
    for (const commit of await all(`repos/${repo}/commits?author=${p.login}`)) {
      for (const f of filesOf(commit.sha)) {
        const k = kindOfPath(f);
        if (k) kinds.add(k);
      }
    }
    const reviewed = await gh(`search/issues?q=${encodeURIComponent(`repo:${repo} is:pr reviewed-by:${p.login} -author:${p.login}`)}&per_page=1`);
    if (reviewed.total_count > 0) kinds.add("review");
    if (kinds.size === 0) kinds.add("code");
    next.push({
      login: p.login,
      name: user.name?.trim() || p.login,
      avatar_url: p.avatar_url,
      profile: `https://github.com/${p.login}`,
      contributions: sortKinds([...kinds]),
    });
    known.delete(p.login.toLowerCase());
  }
  // People added by hand (no commits yet: designers, mentors) stay, after everyone with commits.
  for (const c of known.values()) next.push(c);
  return { ...rc, contributors: next };
}

// ---------------------------------------------------------------------------- CLI

async function main() {
  const args = new Set(process.argv.slice(2));
  let rc = JSON.parse(fs.readFileSync(RC, "utf8"));
  if (args.has("--refresh")) {
    rc = await refresh(rc);
    fs.writeFileSync(RC, `${JSON.stringify(rc, null, 2)}\n`);
  }
  const readme = fs.readFileSync(README, "utf8");
  const next = renderReadme(readme, rc);
  if (args.has("--check")) {
    if (next !== readme) {
      console.error("README contributors are out of date. Run: node scripts/contributors.mjs");
      process.exit(1);
    }
    console.log(`README lists all ${rc.contributors.length} contributors.`);
    return;
  }
  if (next !== readme) fs.writeFileSync(README, next);
  console.log(`README lists ${rc.contributors.length} contributors.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
