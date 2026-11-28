// SEO metadata + vertical leadership names for apps/main-portal.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { resolveLeaders } from "../../apps/main-portal/src/lib/leaders.ts";

const src = path.resolve(import.meta.dirname, "../../apps/main-portal/src");
const read = (f) => fs.readFileSync(path.join(src, f), "utf8");

test("sitemap.ts and robots.ts exist and export a default", () => {
  assert.match(read("app/sitemap.ts"), /export default function sitemap/);
  assert.match(read("app/sitemap.ts"), /lastModified/);
  assert.match(read("app/robots.ts"), /export default function robots/);
  assert.match(read("app/robots.ts"), /sitemap:/);
});

test("root layout sets metadataBase, title template and openGraph", () => {
  const l = read("app/layout.tsx");
  assert.match(l, /metadataBase/);
  assert.match(l, /template:\s*'%s \| SSN Coding Club'/);
  assert.match(l, /openGraph/);
  assert.match(read("lib/site.ts"), /"main-portal"/);
});

test("every public page exports its own metadata", () => {
  for (const p of ["blogs", "blog", "events", "people", "projects", "verticals", "join"]) {
    assert.match(read(`app/${p}/page.tsx`), /export const metadata/, p);
  }
  assert.match(read("app/verticals/[slug]/page.tsx"), /export async function generateMetadata/);
});

test("titles do not repeat the site suffix the template adds", () => {
  for (const f of ["app/blog/page.tsx", "app/verticals/[slug]/page.tsx", "app/blog/[vertical]/[slug]/page.tsx"]) {
    assert.doesNotMatch(read(f), /\| SSN Coding Club/, f);
  }
});

test("blog post metadata is an article with date, authors and cover image", () => {
  const p = read("app/blog/[vertical]/[slug]/page.tsx");
  assert.match(p, /type: "article"/);
  assert.match(p, /publishedTime/);
  assert.match(p, /authors:/);
  assert.match(p, /coverImage/);
});

test("resolveLeaders shows the People name, keeps the login, falls back to the login", () => {
  const people = [{ name: "Sam Dev", github: "BlackScythe123" }, { name: "@ghost", github: "ghost" }];
  const out = resolveLeaders(
    [{ login: "blackscythe123", role: "Deputy" }, { login: "nobody", role: "Vertical Head" }, { login: "ghost", role: "Deputy" }],
    people,
  );
  assert.equal(out[0].displayName, "Sam Dev");
  assert.equal(out[0].login, "blackscythe123");
  assert.equal(out[1].displayName, null);
  assert.equal(out[2].displayName, null);
});

test("vertical page uses resolveLeaders", () => {
  assert.match(read("app/verticals/[slug]/page.tsx"), /resolveLeaders\(/);
});
