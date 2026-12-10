import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

// Bug 2026-12-10: no site rendered LaTeX, so $x^2$ and $$...$$ showed as raw text. Every app that turns
// post markdown into HTML must run the shared math step and load KaTeX's styles, or equations break again
// on that site only. Behaviour is tested in apps/cms-studio/src/lib/__tests__/math.test.ts.
const root = path.resolve(import.meta.dirname, "../..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const apps = fs.readdirSync(path.join(root, "apps")).filter((a) => fs.existsSync(path.join(root, "apps", a, "src/lib/posts.ts")));

test("every_site_that_renders_posts_turns_math_into_equations", () => {
  assert.ok(apps.length >= 10, `found ${apps.length} post renderers`);
  for (const app of apps) {
    const src = read(`apps/${app}/src/lib/posts.ts`);
    assert.match(src, /extractMath\(withoutEmbeds\)/, `${app}: math is taken out before markdown runs`);
    assert.match(src, /injectMath\(injectEmbeds\(/, `${app}: equations are put back after sanitizing`);
  }
  const studio = read("apps/cms-studio/src/lib/renderPreview.ts");
  assert.match(studio, /extractMath\(withoutEmbeds\)/, "the Studio preview shows equations like the sites");
  assert.match(studio, /injectMath\(injectEmbeds\(html, embeds\), math\)/);
});

test("every_site_that_shows_posts_loads_the_equation_styles", () => {
  for (const app of [...apps, "cms-studio"]) {
    const layout = read(`apps/${app}/src/app/layout.tsx`);
    assert.match(layout, /katex\/dist\/katex\.min\.css/, `${app}: KaTeX styles and fonts`);
    assert.match(layout, /@coding-club\/content-render\/styles\/math\.css/, `${app}: long equations scroll on phones`);
    assert.ok(JSON.parse(read(`apps/${app}/package.json`)).dependencies?.katex, `${app}: katex dependency`);
  }
});

test("math_never_trusts_author_commands", () => {
  const math = read("packages/content-render/src/math.ts");
  assert.match(math, /trust: false/, "no \\href, \\url or \\includegraphics from post text");
  assert.match(math, /throwOnError: false/, "a typo in one formula never breaks the whole post");
});
