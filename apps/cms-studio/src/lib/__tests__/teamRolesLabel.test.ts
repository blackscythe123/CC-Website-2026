import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

// Decision (owner, 2026-11-29): the roles screen is "Team & roles" everywhere; "People" means the public People page,
// which is edited under Sections → Club → People. The mobile header and the home card still said "People".
describe("the roles screen is called Team & roles everywhere", () => {
  const src = (f: string) => fs.readFileSync(path.resolve(__dirname, "..", "..", f), "utf8");
  it("no screen labels /admin/roles as People", () => {
    for (const f of ["components/shell/StudioShell.tsx", "app/page.tsx", "components/shell/navItems.ts"]) {
      expect(src(f)).not.toMatch(/\/admin\/roles"[^\n]{0,80}"People"/);
    }
  });
});
