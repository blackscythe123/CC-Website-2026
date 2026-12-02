// Owner decision 2026-12-03: not every vertical project belongs on the main site; the CMS decides per project.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { showsOnMainSite, validateItem } from "../../packages/content-schema/src/sections.mjs";

test("a_vertical_project_can_be_kept_off_the_main_site", () => {
  assert.equal(showsOnMainSite({ scope: "full-stack" }), true, "no choice saved: shown, as before");
  assert.equal(showsOnMainSite({ scope: "full-stack", mainSite: true }), true);
  assert.equal(showsOnMainSite({ scope: "full-stack", mainSite: false }), false);
  assert.equal(showsOnMainSite({ scope: "club", mainSite: false }), true, "the club's own projects always show on the main site");
  const base = { title: "T", tagline: "t", summary: "s", features: [], stack: [], status: "active" };
  assert.ok(validateItem("projects", "p", { ...base, mainSite: false }).ok, "the choice is a valid project field");
  assert.ok(!validateItem("projects", "p", { ...base, mainSite: "no" }).ok, "only yes or no");
  const loader = fs.readFileSync(new URL("../../packages/content-render/src/sections.ts", import.meta.url), "utf8");
  assert.match(loader, /\.filter\(showsOnMainSite\)/, "loadAllProjects must apply the choice");
});
