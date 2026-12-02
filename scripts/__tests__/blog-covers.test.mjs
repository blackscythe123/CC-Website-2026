import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const read = (p) => fs.readFileSync(path.resolve(import.meta.dirname, "../..", p), "utf8");
// Owner request 2026-12-02: blog cover photos in the main site's Chronicle show their real colours (a slight dim only).
test("blog_covers_show_real_colours_not_a_brown_tint", () => {
  // The Chronicle renders in a shadow root styled by blogsStandaloneCSS.ts; scrapbook.css and main-portal keep copies.
  for (const file of ["packages/scrapbook-ui/src/components/blogsStandaloneCSS.ts", "apps/main-portal/src/components/blogsStandaloneCSS.ts", "packages/scrapbook-ui/styles/scrapbook.css"]) {
    const rules = [...read(file).matchAll(/\.article-picture img\{([^}]*)\}/g)].map((m) => m[1]).join(";");
    assert.doesNotMatch(rules, /grayscale|sepia|mix-blend-mode/, `${file}: no grayscale, sepia or blend on cover photos`);
    assert.match(rules, /filter:brightness\(\.9\)/, file);
  }
});
