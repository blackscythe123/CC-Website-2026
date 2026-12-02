import { describe, expect, it } from "vitest";
import { rowsFrom } from "./ManagePanels";

// Owner decision 2026-12-02: a portal's own blocks (apps/<portal>/custom-sections.json, e.g. the AR/VR viewers) are
// rows the Head can switch on/off and move like any section; CMS sections are never affected by them.
const custom = [
  { type: "custom-ar-viewer", title: "AR Viewer" },
  { type: "custom-vr-viewer", title: "VR Viewer" },
];

describe("Sections list with a portal's own blocks", () => {
  it("declared_blocks_are_offered_as_rows_and_keep_the_heads_order", () => {
    const rows = rowsFrom({ sections: [{ type: "projects" }, { type: "custom-vr-viewer", title: "Forest" }, { type: "blogs" }], custom }, "ar-vr-game-dev");
    expect(rows.filter((r) => r.on).map((r) => [r.type, r.title])).toEqual([["projects", ""], ["custom-vr-viewer", "Forest"], ["blogs", ""]]);
    expect(rows.find((r) => r.type === "custom-ar-viewer")).toEqual({ type: "custom-ar-viewer", on: false, title: "", heading: "" });
  });
  it("a_saved_block_the_portal_no_longer_has_is_dropped", () => {
    const rows = rowsFrom({ sections: [{ type: "events" }, { type: "custom-gone" }], custom }, "ar-vr-game-dev");
    expect(rows.some((r) => r.type === "custom-gone")).toBe(false);
    expect(rows.filter((r) => r.on).map((r) => r.type)).toEqual(["blogs", "events"]);
  });
  it("portals_without_blocks_and_the_club_get_no_custom_rows", () => {
    expect(rowsFrom({ sections: [{ type: "events" }] }, "cybersecurity").some((r) => r.type.startsWith("custom-"))).toBe(false);
    expect(rowsFrom({ sections: [{ type: "events" }], custom }, "club").some((r) => r.type.startsWith("custom-"))).toBe(false);
  });
});

it("custom blocks preserve independent heading overrides",()=>{
 const rows=rowsFrom({sections:[{type:"custom-ar-viewer",title:"Viewer",heading:"Explore AR"}],custom},"ar-vr-game-dev");
 expect(rows.find(r=>r.type==="custom-ar-viewer")).toMatchObject({on:true,title:"Viewer",heading:"Explore AR"});
});
