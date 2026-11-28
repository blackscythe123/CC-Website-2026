import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { repurposePost, resolveVertical, portalDomain } from "../repurpose-post.mjs";
import { safeMatter } from "../../packages/content-schema/src/frontmatter.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const PORTALS = path.join(ROOT, "content", "club", "portals.json");
const portals = JSON.parse(fs.readFileSync(PORTALS, "utf8"));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "repurpose-"));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

function post(rel, frontmatterLines) {
  const file = path.join(tmp, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `---\n${frontmatterLines.join("\n")}\n---\n\n## Overview\n\nBody text.\n`);
  return file;
}

test("vertical comes from the file path, not frontmatter", () => {
  assert.equal(resolveVertical("/r/content/verticals/full-stack/posts/a.md", undefined), "full-stack");
  assert.equal(resolveVertical(String.raw`C:\r\content\verticals\ai-ml\posts\a.md`, "club"), "ai-ml");
  assert.equal(resolveVertical("/r/content/club/posts/a.md", undefined), "club");
  assert.equal(resolveVertical("/elsewhere/a.md", "cybersecurity"), "cybersecurity");
});

test("canonical URL uses the real portal domain from portals.json", () => {
  const file = post("content/verticals/full-stack/posts/hello.md", ['title: "Hello"', 'author: "A"', 'date: "2026-01-01"']);
  const r = repurposePost(file, { portalsFile: PORTALS });
  const expected = portals.find((p) => p.vertical === "full-stack").domain;
  assert.equal(r.canonicalUrl, `https://${expected}/posts/hello`);
  assert.doesNotMatch(r.canonicalUrl, /codingclub\.tech/);
  assert.equal(portalDomain("club", PORTALS), portals.find((p) => p.isDefault).domain);
});

test("syndication front matter survives titles with quotes and colons", () => {
  const title = 'Why "quotes": break \\ YAML';
  const file = post("content/verticals/ai-ml/posts/q.md", [`title: ${JSON.stringify(title)}`, 'author: "Ann \\"A\\" Lee"']);
  const r = repurposePost(file, { portalsFile: PORTALS });
  const parsed = safeMatter(r.syndicationDoc);
  assert.equal(parsed.data.title, `Syndication: ${title}`);
  assert.equal(parsed.data.author, 'Ann "A" Lee');
  assert.equal(parsed.data.vertical, "ai-ml");
});
