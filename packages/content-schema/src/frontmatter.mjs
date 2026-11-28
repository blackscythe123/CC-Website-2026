// The only way the repo parses markdown frontmatter. gray-matter picks an engine from the first line, and
// `---js` / `---javascript` / `---coffee` run the frontmatter as code (eval). Content comes from pull requests
// anyone with push access can write, and is parsed by the CMS server (which holds publish tokens) and by
// deploy builds, so only plain `---` YAML is accepted. scripts/__tests__/frontmatter.test.mjs fails if any
// code calls gray-matter's parser directly.
import matter from "gray-matter";

const refuse = (lang) => () => {
  throw new Error(`Frontmatter must be plain YAML ("---"), not "${lang}".`);
};
const OPTIONS = {
  language: "yaml",
  engines: { js: refuse("js"), javascript: refuse("javascript"), coffee: refuse("coffee"), cson: refuse("cson") },
};

/** True when the text has frontmatter opened by something other than a bare `---` line. */
export function hasUnsafeFrontmatterFence(text) {
  const t = String(text ?? "").replace(/^﻿/, "");
  return /^---[^\r\n]/.test(t) && !/^---[ \t]*\r?\n/.test(t);
}

/** gray-matter, restricted to YAML. Throws on any other frontmatter language. */
export function safeMatter(text) {
  if (hasUnsafeFrontmatterFence(text)) throw new Error('Frontmatter must start with a plain "---" line.');
  return matter(String(text ?? ""), OPTIONS);
}
