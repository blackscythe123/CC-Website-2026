import { describe, expect, it } from "vitest";
import { parseStopLines, roadmapToCopy, stopLinesSummary } from "./roadmapTools";

const stop = (n: number) => ({ title: `Stop ${n}`, summary: `Learn ${n}`, practice: `Do ${n}`, prerequisites: n > 1 ? `Stop ${n - 1}` : "None" });
const road = { version: 1, mode: "sea", name: "Web path", stops: [1, 2, 3, 4, 5].map(stop) };

describe("roadmap paste import", () => {
  it("five_lines_become_five_stops_in_order", () => {
    const r = parseStopLines("A | learn a | do a | none\nB | learn b\nC\nD | d | d | d\nE | e");
    expect(r.found).toBe(5);
    expect(r.stops.map((s) => s.title)).toEqual(["A", "B", "C", "D", "E"]);
    expect(r.stops[0]).toEqual({ title: "A", summary: "learn a", practice: "do a", prerequisites: "none" });
    expect(r.stops[2]).toEqual({ title: "C", summary: "", practice: "", prerequisites: "" });
    expect(r.problems).toEqual([]);
    expect(stopLinesSummary(r)).toBe("Found 5 stops.");
  });
  it("fewer_than_five_lines_fill_the_first_stops_and_leave_the_rest_blank_and_say_so", () => {
    const r = parseStopLines("\nA | x\n\nB");
    expect(r.stops).toHaveLength(5);
    expect(r.stops[2].title).toBe("");
    expect(stopLinesSummary(r)).toBe("Found 2 stops; 3 will be left empty.");
  });
  it("extra_lines_are_counted_not_silently_dropped", () => {
    const r = parseStopLines("1\n2\n3\n4\n5\n6\n7");
    expect(r.extra).toBe(2);
    expect(stopLinesSummary(r)).toContain("2 extra lines past stop 5 will not be used");
  });
  it("a_line_with_no_title_or_a_too_long_field_is_listed_with_its_line_number_and_not_cut", () => {
    const r = parseStopLines(` | summary only\nTitle | ${"x".repeat(305)}`);
    expect(r.problems).toEqual([
      { line: 1, reason: "no title" },
      { line: 2, reason: "what you learn is 5 characters too long" },
    ]);
    expect(r.stops[1].summary).toHaveLength(305);
  });
  it("tabs_pasted_from_a_spreadsheet_work_like_bars", () => {
    expect(parseStopLines("A\tlearn\tdo\tneeds").stops[0]).toEqual({ title: "A", summary: "learn", practice: "do", prerequisites: "needs" });
  });
  it("nothing_pasted_gives_five_blank_stops_and_a_plain_note", () => {
    const r = parseStopLines("  \n ");
    expect(r.found).toBe(0);
    expect(stopLinesSummary(r)).toBe("Nothing to import yet.");
  });
});

describe("copy a roadmap from another vertical", () => {
  it("a_valid_roadmap_is_copied_as_editor_values", () => {
    const r = roadmapToCopy(road);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.roadmap).toMatchObject({ mode: "sea", name: "Web path" });
      expect(r.roadmap.stops).toHaveLength(5);
      expect(r.roadmap.stops[1]).toEqual(stop(2));
    }
  });
  it("a_missing_or_invalid_roadmap_gives_a_plain_reason_instead_of_being_copied", () => {
    expect(roadmapToCopy(null)).toEqual({ ok: false, reason: "That vertical has no published roadmap yet." });
    const bad = roadmapToCopy({ ...road, stops: road.stops.slice(0, 3) });
    expect(bad.ok).toBe(false);
  });
});
