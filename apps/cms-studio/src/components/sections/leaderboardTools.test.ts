import { describe, expect, it } from "vitest";
import {
  csvCell,
  csvFileName,
  CSV_TEMPLATE,
  diffSummary,
  entriesToCsv,
  mergeScores,
  moveEntry,
  splitRecords,
  parseScoreLines,
  sortEntries,
  splitCsv,
  startNextPeriod,
  suggestNextPeriod,
  tiedNames,
  uniqueId,
  type BoardRow,
  type EntryRow,
} from "./leaderboardTools";

const e = (name: string, score: string, github = "", note = "", id = ""): EntryRow => ({ id, name, scoreText: score, github, note });
const board = (over: Partial<BoardRow> = {}): BoardRow => ({ id: "fall-2026", title: "Fall", period: "Fall 2026", unit: "points", status: "active", entries: [], ...over });

describe("leaderboard csv", () => {
  it("quotes_cells_with_commas_quotes_and_line_breaks_and_reads_them_back", () => {
    expect(csvCell("plain")).toBe("plain");
    expect(csvCell('say "hi", ok')).toBe('"say ""hi"", ok"');
    const csv = entriesToCsv([e("Doe, Jane", "10", "jane", 'The "best"')]);
    const lines = csv.trim().split("\n");
    expect(lines[0]).toBe("name,score,github,note");
    expect(splitCsv(lines[1])).toEqual(["Doe, Jane", "10", "jane", 'The "best"']);
  });
  it("the_template_parses_into_two_rows_with_no_bad_lines", () => {
    const r = parseScoreLines(CSV_TEMPLATE);
    expect(r.rows).toHaveLength(2);
    expect(r.bad).toEqual([]);
  });
  it("a_download_name_is_safe_and_never_empty", () => {
    expect(csvFileName("Fall 2026: CTF!")).toBe("fall-2026-ctf.csv");
    expect(csvFileName("???", "-template")).toBe("leaderboard-template.csv");
  });
});

describe("parseScoreLines", () => {
  it("skips_a_header_but_lists_bad_lines_instead_of_dropping_them", () => {
    const r = parseScoreLines("name,score\nAsha,12\n,5\nRavi,abc\nMeera,3,@bad name!\nTom,4,@Tom-X,ok");
    expect(r.rows.map((x) => x.name)).toEqual(["Asha", "Tom"]);
    expect(r.rows[1]).toMatchObject({ github: "Tom-X", note: "ok", scoreText: "4" });
    expect(r.bad.map((b) => b.line)).toEqual([3, 4, 5]);
    expect(r.bad.map((b) => b.reason)).toEqual(["no name", "the score isn't a number", "the GitHub name isn't valid"]);
  });
  it("accepts_tab_separated_lines_pasted_from_a_spreadsheet", () => {
    expect(parseScoreLines("Asha\t12\tasha").rows[0]).toMatchObject({ name: "Asha", scoreText: "12", github: "asha" });
  });
});

describe("mergeScores (update scores by name)", () => {
  const base = [e("Asha", "10", "Asha-Dev", "", "asha"), e("Ravi", "5", "", "", "ravi"), e("Zed", "1", "", "", "zed")];
  it("updates_by_github_login_ignoring_letter_case_even_when_the_name_differs", () => {
    const { entries, diff } = mergeScores(base, parseScoreLines("A. Rao,50,asha-dev").rows);
    expect(entries[0]).toMatchObject({ name: "Asha", scoreText: "50", id: "asha" });
    expect(diff.updated).toEqual([{ name: "Asha", from: "10", to: "50" }]);
    expect(entries).toHaveLength(3);
  });
  it("updates_by_name_adds_new_people_and_leaves_everyone_else_untouched", () => {
    const { entries, diff } = mergeScores(base, parseScoreLines("ravi,9\nNew Kid,3,newkid").rows);
    expect(entries.map((x) => x.scoreText)).toEqual(["10", "9", "1", "3"]);
    expect(entries[2]).toEqual(base[2]);
    expect(diff).toMatchObject({ added: [{ name: "New Kid", score: "3" }], untouched: 2 });
    expect(diffSummary(diff)).toBe("1 updated, 1 added");
  });
  it("a_row_with_the_same_score_is_reported_unchanged_and_does_not_touch_the_board", () => {
    const { entries, diff } = mergeScores(base, parseScoreLines("Ravi,5").rows);
    expect(diff.unchanged).toEqual(["Ravi"]);
    expect(diff.updated).toEqual([]);
    expect(entries).toEqual(base);
    expect(diffSummary(diff)).toBe("1 unchanged");
  });
  it("the_same_person_twice_in_one_paste_counts_once_and_the_later_row_wins", () => {
    const { entries, diff } = mergeScores(base, parseScoreLines("Kim,1\nKim,7\nRavi,6\nRavi,8").rows);
    expect(entries.filter((x) => x.name === "Kim")).toHaveLength(1);
    expect(entries.find((x) => x.name === "Kim")?.scoreText).toBe("7");
    expect(entries.find((x) => x.name === "Ravi")?.scoreText).toBe("8");
    expect(diff.added).toHaveLength(1);
    expect(diff.updated).toEqual([{ name: "Ravi", from: "5", to: "8" }]);
  });
  it("does_not_overwrite_a_note_with_an_empty_one_and_never_exceeds_the_board_limit", () => {
    const withNote = [e("Asha", "1", "", "keep me")];
    expect(mergeScores(withNote, parseScoreLines("Asha,2").rows).entries[0].note).toBe("keep me");
    const full = mergeScores([e("A", "1")], parseScoreLines("B,1\nC,1").rows, 2);
    expect(full.entries).toHaveLength(2);
    expect(full.diff.overflow).toBe(1);
  });
  it("does_not_change_the_list_it_was_given", () => {
    const copy = JSON.parse(JSON.stringify(base));
    mergeScores(base, parseScoreLines("Ravi,99\nNew,1").rows);
    expect(base).toEqual(copy);
  });
});

describe("start next period", () => {
  const boards = [board({ entries: [e("Asha", "40", "asha", "n", "asha")] }), board({ id: "other", title: "Other" })];
  it("clones_with_a_new_id_resets_scores_and_archives_the_old_board", () => {
    const r = startNextPeriod(boards, 0, { title: "Fall", period: "Spring 2027", keepScores: false })!;
    expect(r).toHaveLength(3);
    expect(r[0]).toMatchObject({ id: "fall-2026", status: "archived" });
    expect(r[0].entries[0].scoreText).toBe("40");
    expect(r[1]).toMatchObject({ status: "active", period: "Spring 2027", unit: "points" });
    expect(r[1].id).toBe("fall-spring-2027");
    expect(r[1].entries[0]).toMatchObject({ name: "Asha", scoreText: "0", github: "asha", note: "n" });
    expect(r[2].id).toBe("other");
  });
  it("can_keep_scores_and_never_reuses_an_existing_id", () => {
    const again = startNextPeriod(boards, 0, { title: "Fall", period: "Fall 2026", keepScores: true })!;
    expect(again[1].entries[0].scoreText).toBe("40");
    expect(again[1].id).toBe("fall-fall-2026");
    const clash = startNextPeriod(again, 1, { title: "Fall", period: "Fall 2026", keepScores: true })!;
    expect(new Set(clash.map((b) => b.id)).size).toBe(clash.length);
  });
  it("does_not_start_a_period_when_twelve_boards_exist", () => {
    const many = Array.from({ length: 12 }, (_, i) => board({ id: `b${i}` }));
    expect(startNextPeriod(many, 0, { title: "x", period: "y", keepScores: false })).toBeNull();
  });
  it("suggests_the_next_year_only_when_the_period_has_one", () => {
    expect(suggestNextPeriod("Fall 2026")).toBe("Fall 2027");
    expect(suggestNextPeriod("All time")).toBe("");
  });
  it("makes_ids_that_do_not_clash", () => {
    const t = new Set(["a"]);
    expect(uniqueId("a", t)).toBe("a-2");
    expect(uniqueId("a", t)).toBe("a-3");
    expect(uniqueId("", new Set())).toBe("item");
  });
});

describe("sorting and moving rows", () => {
  const rows = [e("Cy", "5"), e("Al", "9"), e("Bo", "9"), e("Di", "")];
  it("sorting_by_score_keeps_the_heads_order_for_equal_scores_and_blank_scores_last", () => {
    expect(sortEntries(rows, "score").map((x) => x.name)).toEqual(["Al", "Bo", "Cy", "Di"]);
    expect(sortEntries([e("Tarun", "4"), e("Sanjay", "3"), e("Rasika", "4")], "score").map((x) => x.name)).toEqual(["Tarun", "Rasika", "Sanjay"]);
  });
  it("the_editor_names_who_shares_a_score", () => {
    expect(tiedNames([e("Rasika", "4"), e("Tarun S", "4"), e("Sanjay N", "3"), e("Ana", ""), e("Bo", "")])).toEqual([["Rasika", "Tarun S"]]);
    expect(tiedNames([e("A", "1"), e("B", "2")])).toEqual([]);
  });
  it("sorts_by_name", () => {
    expect(sortEntries(rows, "name").map((x) => x.name)).toEqual(["Al", "Bo", "Cy", "Di"]);
  });
  it("moves_a_row_to_a_position_and_clamps_out_of_range_positions", () => {
    expect(moveEntry([1, 2, 3, 4], 0, 2)).toEqual([2, 3, 1, 4]);
    expect(moveEntry([1, 2, 3, 4], 3, 0)).toEqual([4, 1, 2, 3]);
    expect(moveEntry([1, 2, 3], 0, 99)).toEqual([2, 3, 1]);
    expect(moveEntry([1, 2, 3], 1, 1)).toEqual([1, 2, 3]);
    expect(moveEntry([1, 2, 3], 9, 0)).toEqual([1, 2, 3]);
  });
});

describe("csv safety and round trips", () => {
  it("a_cell_that_starts_like_a_formula_is_exported_with_a_leading_quote_and_read_back_unchanged", () => {
    expect(csvCell("=HYPERLINK(\"x\")")).toBe('"\'=HYPERLINK(""x"")"');
    for (const bad of ["=1+1", "+1", "-1+2", "@SUM(A1)", "\tcmd"]) expect(csvCell(bad).startsWith("'") || csvCell(bad).startsWith("\"'")).toBe(true);
    const csv = entriesToCsv([e("=cmd|' /C calc'!A0", "-5", "jane", "@evil")]);
    const line = csv.trim().split("\n")[1];
    expect(line.startsWith("'=")).toBe(true);
    expect(line).toContain(",-5,"); // a plain number stays a number
    expect(splitCsv(line)).toEqual(["=cmd|' /C calc'!A0", "-5", "jane", "@evil"]);
  });
  it("a_quoted_multi_line_note_round_trips_through_export_and_import", () => {
    const entries = [e("Asha", "10", "asha", "line one\nline two"), e("Ravi", "5")];
    const r = parseScoreLines(entriesToCsv(entries));
    expect(r.bad).toEqual([]);
    expect(r.rows.map((x) => x.name)).toEqual(["Asha", "Ravi"]);
    expect(r.rows[0].note).toBe("line one\nline two");
    expect(splitRecords('a,"x\ny"\r\nb,2\n\n').map((x) => x.line)).toEqual([1, 3]);
  });
  it("a_first_line_that_looks_like_data_but_has_a_bad_score_is_reported_not_taken_for_a_header", () => {
    const r = parseScoreLines("Asha,twelve\nRavi,5");
    expect(r.rows.map((x) => x.name)).toEqual(["Ravi"]);
    expect(r.bad).toEqual([expect.objectContaining({ line: 1, reason: "the score isn't a number" })]);
    expect(parseScoreLines("Name,Points\nRavi,5").bad).toEqual([]);
  });
});

describe("mergeScores github and notes", () => {
  it("a_github_login_that_matches_nobody_adds_a_new_entry_and_never_takes_over_another_persons_login", () => {
    const base = [e("Asha", "10", "asha-dev", "", "asha")];
    const { entries } = mergeScores(base, parseScoreLines("Asha,50,someone-else").rows);
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({ github: "asha-dev", scoreText: "10" });
    expect(entries[1]).toMatchObject({ name: "Asha", github: "someone-else", scoreText: "50" });
  });
  it("an_empty_note_column_clears_the_note_but_a_missing_column_keeps_it", () => {
    const base = [e("Asha", "1", "", "old note")];
    expect(mergeScores(base, parseScoreLines("Asha,2,,").rows).entries[0].note).toBe("");
    expect(mergeScores(base, parseScoreLines("Asha,2").rows).entries[0].note).toBe("old note");
  });
});
