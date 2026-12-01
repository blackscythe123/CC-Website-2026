import { describe, expect, it } from "vitest";
import { normalizeClubRoles, pruneSectionEditors } from "./roles";
import { canManageSections, editableTargets, grantProblem, sectionEditorRole } from "./sections-auth";
import { classifySectionFiles, itemFileText, sectionFileProblems } from "./sections-pipeline";

const EV = "content/verticals/ai-ml/events/orientation.md";
const IMG = "apps/main-portal/public/uploads/sections/ai-ml/orientation-x1.png";

describe("classifySectionFiles (what a section request may change)", () => {
  it("accepts one section file, plus new images in that scope's folder", () => {
    expect(classifySectionFiles([{ filename: EV, status: "added" }])).toMatchObject({ ok: true, kind: "content", scope: "ai-ml", type: "events", slug: "orientation" });
    expect(classifySectionFiles([{ filename: EV, status: "modified" }, { filename: IMG, status: "added" }])).toMatchObject({ ok: true, uploads: [IMG] });
    expect(classifySectionFiles([{ filename: "content/verticals/ai-ml/sections.json", status: "modified" }])).toMatchObject({ ok: true, kind: "config" });
    expect(classifySectionFiles([{ filename: "content/club/people/pr/asha.md", status: "added" }])).toMatchObject({ ok: true, scope: "club", type: "people", team: "pr" });
  });

  it("refuses anything riding along, in any order", () => {
    for (const extra of ["content/club/roles.json", ".github/workflows/ci.yml", "content/verticals/ai-ml/projects/x.md", "content/verticals/cp/events/x.md", "apps/main-portal/src/app/page.tsx"]) {
      expect(classifySectionFiles([{ filename: EV, status: "added" }, { filename: extra, status: "added" }]).ok).toBe(false);
      expect(classifySectionFiles([{ filename: extra, status: "added" }, { filename: EV, status: "added" }]).ok).toBe(false);
    }
  });

  it("refuses renames, replaced images, images in another scope, images with a removal or with sections.json", () => {
    expect(classifySectionFiles([{ filename: EV, status: "renamed" }]).ok).toBe(false);
    expect(classifySectionFiles([{ filename: EV, status: "modified" }, { filename: IMG, status: "modified" }]).ok).toBe(false);
    expect(classifySectionFiles([{ filename: EV, status: "added" }, { filename: "apps/main-portal/public/uploads/sections/full-stack/a.png", status: "added" }]).ok).toBe(false);
    expect(classifySectionFiles([{ filename: EV, status: "removed" }, { filename: IMG, status: "added" }]).ok).toBe(false);
    expect(classifySectionFiles([{ filename: "content/verticals/ai-ml/sections.json", status: "modified" }, { filename: IMG, status: "added" }]).ok).toBe(false);
    expect(classifySectionFiles([{ filename: "content/verticals/ai-ml/sections.json", status: "removed" }]).ok).toBe(false);
    expect(classifySectionFiles([{ filename: "apps/main-portal/public/uploads/sections/ai-ml/a.svg", status: "added" }, { filename: EV, status: "added" }]).ok).toBe(false);
    expect(classifySectionFiles([]).ok).toBe(false);
  });
});

describe("item files", () => {
  it("round-trips through the shared schema, and hostile values stay plain data", () => {
    const text = itemFileText({ title: "A: b\n---\nx", date: "2026-12-02", venue: "v", kind: "talk", summary: "s" }, "Body");
    expect(sectionFileProblems(EV, text)).toEqual([]);
    expect(sectionFileProblems(EV, itemFileText({ title: "t", date: "2026-12-02", venue: "v", kind: "talk", summary: "s", poster: "/uploads/../x.png" }, ""))).not.toEqual([]);
  });
});

describe("section permissions", () => {
  const roles = normalizeClubRoles({
    superadmins: ["sa"],
    vertical_heads: { "ai-ml": ["h"] },
    deputies: { "ai-ml": ["d"] },
    members: { "ai-ml": ["m", "gone"] },
    section_editors: { "ai-ml": { events: ["m", "x", "ghost"], bogus: ["m"] }, unknown: { events: ["m"] } },
    pr_heads: ["p", "bad name!"],
  });

  it("normalises grants: unknown verticals/types and invalid logins are dropped", () => {
    expect(roles.section_editors).toEqual({ "ai-ml": { events: ["m", "x", "ghost"] } });
    expect(roles.pr_heads).toEqual(["p"]);
  });

  it("a grant only counts for a current Member or Deputy of that vertical", () => {
    expect(sectionEditorRole(roles, "m", { scope: "ai-ml", type: "events" })).toBe("editor");
    expect(sectionEditorRole(roles, "M", { scope: "ai-ml", type: "events" })).toBe("editor");
    expect(sectionEditorRole(roles, "x", { scope: "ai-ml", type: "events" })).toBeNull();
    expect(sectionEditorRole(roles, "m", { scope: "ai-ml", type: "projects" })).toBeNull();
    expect(sectionEditorRole(roles, "d", { scope: "ai-ml", type: "events" })).toBeNull();
    expect(sectionEditorRole(roles, "h", { scope: "ai-ml", type: "leaderboard" })).toBe("vertical_head");
    expect(sectionEditorRole(roles, "sa", { scope: "full-stack", type: "events" })).toBe("superadmin");
  });

  it("club scope: other sections need Superadmin, Office Bearer or a grant; people go to PR Heads and a vertical's own Head", () => {
    // Owner decision 2026-12-01: club sections are no longer Superadmin-only (Office Bearers and grants; see clubAccess.test.ts).
    expect(sectionEditorRole(roles, "h", { scope: "club", type: "events" })).toBeNull();
    expect(sectionEditorRole(roles, "p", { scope: "club", type: "roadmap" })).toBeNull();
    expect(sectionEditorRole(roles, "p", { scope: "club", type: "people", team: "office-bearers" })).toBe("pr_head");
    expect(sectionEditorRole(roles, "h", { scope: "club", type: "people", team: "ai-ml" })).toBe("vertical_head");
    expect(sectionEditorRole(roles, "h", { scope: "club", type: "people", team: "pr" })).toBeNull();
    expect(sectionEditorRole(roles, "sa", { scope: "club", type: "people", team: "nope" })).toBeNull();
    expect(sectionEditorRole(roles, "h", { scope: "ai-ml", type: "people" })).toBeNull();
  });

  it("managing sections and grants", () => {
    expect(canManageSections(roles, "h", "ai-ml")).toBe(true);
    expect(canManageSections(roles, "d", "ai-ml")).toBe(false);
    expect(canManageSections(roles, "h", "full-stack")).toBe(false);
    expect(grantProblem(roles, "ai-ml", "events", "x")).not.toBeNull();
    expect(grantProblem(roles, "ai-ml", "people", "m")).toBeNull(); // owner decision 2026-12-01: People (own team) can be granted
    expect(grantProblem(roles, "ai-ml", "nonsense", "m")).not.toBeNull();
    expect(grantProblem(roles, "ai-ml", "events", "d")).toBeNull();
    expect(editableTargets(roles, "m", ["ai-ml", "full-stack"])).toEqual([{ scope: "ai-ml", types: ["events"], manage: false }]);
  });
});

describe("EGM findings", () => {
  it("prototype names are never sections, verticals or teams", () => {
    const roles = normalizeClubRoles({ superadmins: ["sa"], vertical_heads: { "ai-ml": ["h"] } });
    for (const scope of ["constructor", "__proto__", "toString"]) {
      expect(sectionEditorRole(roles, "sa", { scope, type: "events" })).toBeNull();
      expect(canManageSections(roles, "h", scope)).toBe(false);
    }
    expect(sectionEditorRole(roles, "sa", { scope: "ai-ml", type: "constructor" as never })).toBeNull();
    expect(sectionEditorRole(roles, "sa", { scope: "club", type: "people", team: "constructor" })).toBeNull();
  });

  it("section access is pruned when someone leaves the vertical, so it can't come back on rejoining", () => {
    const roles = normalizeClubRoles({
      superadmins: ["sa"],
      members: { "ai-ml": ["m"] },
      deputies: { "ai-ml": [] },
      section_editors: { "ai-ml": { events: ["m", "left"], leaderboard: ["left"] } },
    });
    expect(pruneSectionEditors(roles).section_editors).toEqual({ "ai-ml": { events: ["m"] } });
  });

  it("uploads are only allowed with events and people", () => {
    expect(classifySectionFiles([{ filename: "content/verticals/ai-ml/leaderboard.json", status: "modified" }, { filename: IMG, status: "added" }]).ok).toBe(false);
    expect(classifySectionFiles([{ filename: "content/verticals/ai-ml/resources/a.md", status: "added" }, { filename: IMG, status: "added" }]).ok).toBe(false);
  });
});

describe("classifySectionFiles for batches (many items, one request)", () => {
  const ev = (s: string, status = "added") => ({ filename: `content/verticals/ai-ml/events/${s}.md`, status });
  const person = (team: string, s: string, status = "added") => ({ filename: `content/club/people/${team}/${s}.md`, status });

  it("accepts many items of one scope and type, returning every item", () => {
    const r = classifySectionFiles([ev("a"), ev("b", "modified"), ev("c", "removed")]);
    expect(r).toMatchObject({ ok: true, kind: "content", scope: "ai-ml", type: "events", slug: "a", path: ev("a").filename });
    expect(r.ok && r.kind === "content" && r.items.map((i) => [i.slug, i.status])).toEqual([["a", "added"], ["b", "modified"], ["c", "removed"]]);
  });

  it("people may span teams inside the club folder", () => {
    const r = classifySectionFiles([person("pr", "asha"), person("ai-ml", "ben"), person("full-stack", "chi", "removed")]);
    expect(r.ok && r.kind === "content" && r.items.map((i) => i.team)).toEqual(["pr", "ai-ml", "full-stack"]);
  });

  it("refuses mixed types, mixed scopes, and JSON files or sections.json next to items", () => {
    expect(classifySectionFiles([ev("a"), { filename: "content/verticals/ai-ml/projects/p.md", status: "added" }]).ok).toBe(false);
    expect(classifySectionFiles([ev("a"), { filename: "content/verticals/full-stack/events/a.md", status: "added" }]).ok).toBe(false);
    expect(classifySectionFiles([ev("a"), { filename: "content/club/events/a.md", status: "added" }]).ok).toBe(false);
    expect(classifySectionFiles([ev("a"), { filename: "content/verticals/ai-ml/leaderboard.json", status: "modified" }]).ok).toBe(false);
    expect(classifySectionFiles([{ filename: "content/verticals/ai-ml/leaderboard.json", status: "modified" }, ev("a")]).ok).toBe(false);
    expect(classifySectionFiles([ev("a"), { filename: "content/verticals/ai-ml/sections.json", status: "modified" }]).ok).toBe(false);
    expect(classifySectionFiles([ev("a"), { ...ev("b"), status: "renamed" }]).ok).toBe(false);
    expect(classifySectionFiles([ev("a"), { filename: "content/club/roles.json", status: "modified" }]).ok).toBe(false);
  });

  it("images: events and people only, in the scope's folder, added only, never with only removals", () => {
    const up = (scope: string, n = "x.png", status = "added") => ({ filename: `apps/main-portal/public/uploads/sections/${scope}/${n}`, status });
    expect(classifySectionFiles([ev("a"), ev("b", "removed"), up("ai-ml")])).toMatchObject({ ok: true, uploads: [up("ai-ml").filename] });
    expect(classifySectionFiles([person("pr", "a"), person("ai-ml", "b"), up("club")]).ok).toBe(true);
    expect(classifySectionFiles([ev("a", "removed"), ev("b", "removed"), up("ai-ml")]).ok).toBe(false);
    expect(classifySectionFiles([ev("a"), ev("b"), up("full-stack")]).ok).toBe(false);
    expect(classifySectionFiles([ev("a"), ev("b"), up("ai-ml", "x.png", "modified")]).ok).toBe(false);
    const projects = [1, 2].map((n) => ({ filename: `content/verticals/ai-ml/projects/p${n}.md`, status: "added" }));
    expect(classifySectionFiles([...projects, up("ai-ml")]).ok).toBe(false);
  });

  it("allows up to 40 files including images and refuses more", () => {
    const items = Array.from({ length: 30 }, (_, i) => ev(`e${i}`));
    const ups = Array.from({ length: 10 }, (_, i) => ({ filename: `apps/main-portal/public/uploads/sections/ai-ml/p${i}.png`, status: "added" }));
    expect(classifySectionFiles([...items, ...ups]).ok).toBe(true);
    expect(classifySectionFiles([...items, ...ups, ev("extra")]).ok).toBe(false);
  });

  it("a single JSON file or sections.json keeps its old shape", () => {
    expect(classifySectionFiles([{ filename: "content/verticals/ai-ml/leaderboard.json", status: "modified" }])).toMatchObject({ ok: true, kind: "content", type: "leaderboard" });
    expect(classifySectionFiles([{ filename: "content/verticals/ai-ml/sections.json", status: "modified" }])).toMatchObject({ ok: true, kind: "config" });
  });
});
