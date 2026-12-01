import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (f: string) => readFileSync(join(__dirname, f), "utf8");

describe("track editor moves resources with buttons, not typed numbers", () => {
  const editor = read("TrackEditor.tsx");
  const bulk = read("BulkTools.tsx");

  it("a_resource_is_moved_with_up_and_down_buttons_not_a_typed_position_box", () => {
    expect(editor).not.toContain("PositionBox");
    expect(bulk).not.toContain("PositionBox");
    expect(editor).toContain('label="Move up"');
    expect(editor).toContain('label="Move down"');
  });

  it("moving_selected_resources_has_no_typed_place_number", () => {
    expect(editor).not.toContain("Place (blank");
    expect(editor).not.toContain("move-selected-at");
  });

  it("the_bulk_select_checkbox_is_labelled_select_to_move", () => {
    expect(editor).toMatch(/Select to move/);
  });
});
