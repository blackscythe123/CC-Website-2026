import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { dragSteps, moveItem } from "./sortableSteps";

// Owner request (2026-12-01): every reorderable list in the CMS is a drag-and-drop sortable list with a drag
// handle (mouse, touch and keyboard), and keeps its up/down arrows for people who prefer buttons.
const src = (p: string) => readFileSync(join(__dirname, "..", "..", p), "utf8");
const LISTS = [
  "components/sections/ManagePanels.tsx", // "Shown on the portal" order (verticals and the Club)
  "app/admin/sections/page.tsx", // People, Senior Tapes, Find Your People, Hall of Fame order
  "components/sections/LeaderboardEditor.tsx", // leaderboard rows
  "components/tracks/TrackEditor.tsx", // track topics, subtopics and resources
];

describe("sortable lists", () => {
  it("a_drag_becomes_the_same_moves_the_arrows_make", () => {
    expect(dragSteps(1, 4)).toEqual([{ index: 1, direction: 1 }, { index: 2, direction: 1 }, { index: 3, direction: 1 }]);
    expect(dragSteps(3, 1)).toEqual([{ index: 3, direction: -1 }, { index: 2, direction: -1 }]);
    expect(dragSteps(2, 2)).toEqual([]);
    expect(dragSteps(-1, 2)).toEqual([]);
  });

  it("dropping_a_row_puts_it_exactly_there_and_dropping_it_back_restores_the_order", () => {
    const list = ["a", "b", "c", "d"];
    expect(moveItem(list, 0, 2)).toEqual(["b", "c", "a", "d"]);
    expect(moveItem(list, 3, 0)).toEqual(["d", "a", "b", "c"]);
    expect(moveItem(moveItem(list, 1, 3), 3, 1)).toEqual(list);
    expect(moveItem(list, 0, 9)).toEqual(list);
  });

  it("every_reorderable_list_is_draggable_with_a_handle_and_keeps_its_arrows", () => {
    for (const file of LISTS) {
      const s = src(file);
      expect(s, file).toContain("<SortableList");
      expect(s, file).toMatch(/ArrowUp/);
      expect(s, file).toMatch(/ArrowDown/);
      expect(s, file).not.toMatch(/draggable\s*\n|onDragStart=/); // no leftover mouse-only HTML drag
    }
  });

  it("the_shared_list_works_with_mouse_touch_and_keyboard_and_labels_each_handle", () => {
    const s = src("components/ui/SortableList.tsx");
    for (const sensor of ["PointerSensor", "TouchSensor", "KeyboardSensor"]) expect(s).toContain(sensor);
    expect(s).toContain("aria-label={`Drag to reorder ${label}`}");
  });

  it("dragging_a_section_item_stages_the_same_order_values_as_pressing_the_arrows", () => {
    const page = src("app/admin/sections/page.tsx");
    expect(page).toMatch(/moveItem\(shown\[from\]\.row\.slug, b > a \? 1 : -1, Math\.abs\(b - a\)\)/);
    expect(page).toMatch(/for \(let k = 0; k < steps; k\+\+\)/);
  });
});
