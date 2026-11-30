import { describe, expect, it } from "vitest";
import { buildCodeowners, normalizeClubRoles } from "./roles";

// Regression (EGM scan 2026-11-28): CODEOWNERS uses the last matching line, and each vertical's line listed only
// its Head and Deputies, so Superadmins (full access everywhere) stopped being owners of that vertical's content.
describe("buildCodeowners", () => {
  const roles = normalizeClubRoles({
    superadmins: ["sa1", "sa2"],
    vertical_heads: { "full-stack": ["head"] },
    deputies: { "full-stack": ["dep"] },
  });
  const lines = buildCodeowners(roles).split("\n");

  it("every content/verticals line includes every Superadmin", () => {
    const vertical = lines.filter((l) => l.startsWith("content/verticals/"));
    expect(vertical).toHaveLength(8);
    for (const l of vertical) expect(l).toMatch(/@sa1\b.*@sa2\b|@sa2\b.*@sa1\b/);
  });

  it("a vertical's Head and Deputies are owners of their vertical only", () => {
    expect(lines.find((l) => l.startsWith("content/verticals/full-stack/"))).toBe("content/verticals/full-stack/** @sa1 @sa2 @head @dep");
    expect(lines.find((l) => l.startsWith("content/verticals/ai-ml/"))).toBe("content/verticals/ai-ml/** @sa1 @sa2");
  });

  // Owner decision 2026-11-30: code changes go through the repository maintainer only (site.json repo owner).
  it("all code is owned by the repository maintainer alone, never by other superadmins", () => {
    expect(lines.filter((l) => l.startsWith("* "))).toEqual(["* @blackscythe123"]);
    const codeLines = lines.filter((l) => l.trim() && !l.startsWith("#") && !l.startsWith("content/"));
    expect(codeLines).toEqual(["* @blackscythe123"]);
  });

  it("nobody is listed twice", () => {
    const both = normalizeClubRoles({ superadmins: ["sa1"], deputies: { "full-stack": ["SA1", "dep"] } });
    expect(buildCodeowners(both).split("\n").find((l) => l.startsWith("content/verticals/full-stack/"))).toBe("content/verticals/full-stack/** @sa1 @dep");
  });
});
