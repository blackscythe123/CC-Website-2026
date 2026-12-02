import { describe, expect, it } from "vitest";
import { configChanged } from "./ManagePanels";

// Regression (PR #48, 2026-11-29): "Save as a request" could be pressed with nothing changed, opening a request
// that only created an empty sections.json (same meaning as no file).
describe("configChanged", () => {
  it("nothing switched on equals no file at all", () => {
    expect(configChanged(null, { version: 1, sections: [] })).toBe(false);
    expect(configChanged({ sections: [] }, { version: 1, sections: [] })).toBe(false);
  });
  it("implicit Blogs remains unchanged until moved or renamed", () => {
    const saved={sections:[{type:"events" as const}]};
    expect(configChanged(saved,{version:1,sections:[{type:"blogs"},{type:"events"}]})).toBe(false);
    expect(configChanged(saved,{version:1,sections:[{type:"events"},{type:"blogs"}]})).toBe(true);
  });
  it("turning on, reordering or renaming a section is a change", () => {
    expect(configChanged(null, { version: 1, sections: [{ type: "events" }] })).toBe(true);
    const saved = { sections: [{ type: "events" as const }, { type: "projects" as const }] };
    expect(configChanged(saved, { version: 1, sections: [{ type: "events" }, { type: "projects" }] })).toBe(false);
    expect(configChanged(saved, { version: 1, sections: [{ type: "projects" }, { type: "events" }] })).toBe(true);
    expect(configChanged(saved, { version: 1, sections: [{ type: "events", title: "Meetups" }, { type: "projects" }] })).toBe(true);
  });
});

it("detects independent heading edits and preserves whitespace normalization", () => {
 const saved={sections:[{type:"hall-of-fame" as const,heading:"Contributor of the Month"}]};
 expect(configChanged(saved,{sections:[{type:"hall-of-fame",heading:"Hall of Fame"}]})).toBe(true);
 expect(configChanged(saved,{sections:[{type:"hall-of-fame",heading:" Contributor of the Month "}]})).toBe(false);
});
