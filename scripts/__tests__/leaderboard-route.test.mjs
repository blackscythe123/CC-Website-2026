// Regression (EGM scan 2026-11-28): the live leaderboard route failed silently (bad file, GitHub errors), so a
// broken leaderboard just kept showing the old copy with no trace. Every portal's copy must log and stay identical.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..", "..");
const routeOf = (a) => path.join(root, "apps", a, "src/app/api/leaderboard/route.ts");
// The main site's route serves the Club's own leaderboard and is the only one that differs (see below).
const routes = fs.readdirSync(path.join(root, "apps")).filter((a) => a !== "main-portal").map(routeOf).filter((p) => fs.existsSync(p));

test("every vertical portal has the same leaderboard route, and it logs every fallback", () => {
  assert.ok(routes.length >= 9, `expected 8 portals + template, found ${routes.length}`);
  const first = fs.readFileSync(routes[0], "utf8");
  for (const r of routes) assert.equal(fs.readFileSync(r, "utf8"), first, `${r} differs`);
  assert.equal((first.match(/console\.warn\(/g) || []).length, 3, "invalid file, GitHub error and network error must each be logged");
  assert.match(first, /export const revalidate = 300/);
});

test("the_main_site_serves_the_clubs_leaderboard_with_the_same_logging_and_cache", () => {
  const portal = fs.readFileSync(routes[0], "utf8");
  const main = fs.readFileSync(routeOf("main-portal"), "utf8");
  // Same route body; only the scope differs (portalConfig.verticalSlug -> "club").
  const normalised = portal.replaceAll("portalConfig.verticalSlug", "SCOPE");
  const body = (t) => t.slice(t.indexOf("export async function GET"));
  assert.equal(body(main), body(normalised));
  assert.match(main, /const SCOPE = "club"/);
  assert.doesNotMatch(main, /portalConfig/);
  assert.match(main, /export const revalidate = 300/);
  assert.equal((main.match(/console\.warn\(/g) || []).length, 3);
  assert.match(fs.readFileSync(path.join(root, "packages/content-render/src/repo.ts"), "utf8"), /content\/club\/\$\{file\}/);
});
