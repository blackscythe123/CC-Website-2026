import { describe, expect, it } from "vitest";
import { validateTrack } from "@coding-club/content-schema/tracks";
import { emptyItem, emptySubtopic, emptyTopic, toTrack, type EditItem, type EditTrack } from "@/lib/trackEditor";
import {
  allItems,
  appendItems,
  csvImportSummary,
  duplicateSubtopic,
  duplicateTopic,
  importTrackCsv,
  linksSummary,
  listSections,
  moveItemsTo,
  moveItemToPosition,
  parseResourceLines,
  pruneKeys,
  titleFromUrl,
  toggleKey,
  trackToCsv,
  TRACK_CSV_TEMPLATE,
} from "./trackTools";

const VIDEO = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
const LIST = "https://www.youtube.com/playlist?list=PLabcdefghij1234";
const item = (title: string, url = "https://example.com/" + title, type: "link" | "video" = "link"): EditItem => ({ ...emptyItem(type), title, url });

function track(): EditTrack {
  const t1 = { ...emptyTopic(), id: "arrays", title: "Arrays", items: [item("a1"), item("a2")] };
  const sub = { ...emptySubtopic(), id: "window", title: "Window", items: [item("w1")] };
  t1.subtopics = [sub];
  const t2 = { ...emptyTopic(), id: "graphs", title: "Graphs", items: [item("g1")] };
  return { title: "T", summary: "", topics: [t1, t2] };
}
const titles = (items: EditItem[]) => items.map((i) => i.title);
const valid = (e: EditTrack) => validateTrack(toTrack(e, "full-stack"), { vertical: "full-stack", slug: "t" });

describe("paste links", () => {
  it("reads_title_bar_url_title_dash_url_and_bare_urls", () => {
    const r = parseResourceLines(`Two Sum | https://leetcode.com/problems/two-sum/\nGraphs intro - https://example.com/graphs\nhttps://example.com/some-page-name`);
    expect(r.bad).toEqual([]);
    expect(r.items.map((i) => [i.title, i.url])).toEqual([
      ["Two Sum", "https://leetcode.com/problems/two-sum/"],
      ["Graphs intro", "https://example.com/graphs"],
      ["example.com: some page name", "https://example.com/some-page-name"],
    ]);
    expect(r.autoTitled).toBe(1);
  });
  it("a_dash_inside_the_title_or_the_url_is_not_a_separator", () => {
    const r = parseResourceLines("Back-to-basics - https://example.com/a-b-c");
    expect(r.items[0]).toMatchObject({ title: "Back-to-basics", url: "https://example.com/a-b-c" });
  });
  it("youtube_videos_and_playlists_become_video_items_everything_else_a_link", () => {
    const r = parseResourceLines(`Intro | ${VIDEO}\nAll lessons | ${LIST}\nNotes | https://example.com/n`);
    expect(r.items.map((i) => i.type)).toEqual(["video", "video", "link"]);
    expect(titleFromUrl(LIST)).toBe("YouTube playlist");
  });
  it("invalid_lines_are_listed_with_line_numbers_and_reasons_not_dropped", () => {
    const r = parseResourceLines(`just words\nNotes | http://example.com/insecure\nOk | https://example.com/ok\nBad | https://user:pw@example.com/x\nOk again | https://example.com/ok\n${"x".repeat(130)} | https://example.com/long`);
    expect(r.items).toHaveLength(1);
    expect(r.bad.map((b) => [b.line, b.reason])).toEqual([
      [1, "no link found"],
      [2, "the link must start with https://"],
      [4, "the link can't contain a user name or password"],
      [5, "this link is already in the track or earlier in the list"],
      [6, "the title is 10 characters too long"],
    ]);
    expect(linksSummary(r)).toBe("1 resource ready (0 videos, 1 link); 5 lines can't be used.");
  });
  it("a_link_already_in_the_track_is_reported_as_skipped", () => {
    const r = parseResourceLines("Again | https://example.com/a1", ["https://example.com/a1"]);
    expect(r.items).toEqual([]);
    expect(r.bad).toHaveLength(1);
  });
  it("pasted_resources_make_a_track_that_passes_validateTrack", () => {
    const r = parseResourceLines(`Intro | ${VIDEO}\nNotes | https://example.com/n`);
    const e = appendItems(track(), listSections(track())[0].key, []);
    const base = track();
    const out = appendItems(base, base.topics[0].key, r.items);
    expect(titles(out.topics[0].items)).toEqual(["a1", "a2", "Intro", "Notes"]);
    expect(valid(out).ok).toBe(true);
    expect(e).toBeTruthy();
  });
});

describe("move selected", () => {
  it("moves_many_resources_from_different_sections_to_the_end_of_a_target_keeping_ids_and_order", () => {
    const e = track();
    e.topics[0].items[0].id = "keep1";
    const keys = [e.topics[1].items[0].key, e.topics[0].items[0].key, e.topics[0].subtopics[0].items[0].key];
    const out = moveItemsTo(e, keys, e.topics[1].key);
    expect(titles(out.topics[0].items)).toEqual(["a2"]);
    expect(out.topics[0].subtopics[0].items).toEqual([]);
    expect(titles(out.topics[1].items)).toEqual(["a1", "w1", "g1"].sort((a, b) => ["a1", "w1", "g1"].indexOf(a) - ["a1", "w1", "g1"].indexOf(b)));
    expect(out.topics[1].items.find((i) => i.title === "a1")?.id).toBe("keep1");
    expect(allItems(out)).toHaveLength(allItems(e).length);
  });
  it("moves_to_a_chosen_position_among_what_stays_in_the_target", () => {
    const e = track();
    const out = moveItemsTo(e, [e.topics[1].items[0].key], e.topics[0].key, 1);
    expect(titles(out.topics[0].items)).toEqual(["a1", "g1", "a2"]);
    expect(moveItemsTo(e, [e.topics[1].items[0].key], e.topics[0].key, 99).topics[0].items.at(-1)?.title).toBe("g1");
    expect(moveItemsTo(e, [e.topics[1].items[0].key], e.topics[0].key, -5).topics[0].items[0].title).toBe("g1");
  });
  it("moving_inside_the_same_section_reorders_and_a_subtopic_can_be_the_target", () => {
    const e = track();
    const sameSection = moveItemsTo(e, [e.topics[0].items[0].key], e.topics[0].key, 1);
    expect(titles(sameSection.topics[0].items)).toEqual(["a2", "a1"]);
    const intoSub = moveItemsTo(e, [e.topics[1].items[0].key], e.topics[0].subtopics[0].key);
    expect(titles(intoSub.topics[0].subtopics[0].items)).toEqual(["w1", "g1"]);
  });
  it("an_unknown_target_or_empty_selection_changes_nothing_and_the_input_is_never_edited", () => {
    const e = track();
    const snapshot = JSON.stringify(e);
    expect(moveItemsTo(e, [e.topics[0].items[0].key], "nope")).toBe(e);
    expect(moveItemsTo(e, [], e.topics[0].key)).toBe(e);
    moveItemsTo(e, [e.topics[0].items[0].key], e.topics[1].key);
    expect(JSON.stringify(e)).toBe(snapshot);
  });
  it("move_to_position_and_selection_helpers_work", () => {
    const e = track();
    expect(titles(moveItemToPosition(e.topics[0].items, 0, 1))).toEqual(["a2", "a1"]);
    expect(toggleKey(["a"], "b", true)).toEqual(["a", "b"]);
    expect(toggleKey(["a", "b"], "a", false)).toEqual(["b"]);
    const k = e.topics[0].items[0].key;
    expect(pruneKeys(e, [k, "gone"])).toEqual([k]);
  });
});

describe("duplicate", () => {
  it("duplicating_a_topic_copies_subtopics_and_resources_with_new_keys_and_no_ids_right_after_it", () => {
    const e = track();
    e.topics[0].items[0].id = "abc12";
    const r = duplicateTopic(e, e.topics[0].key)!;
    expect(r.edit.topics.map((t) => t.title)).toEqual(["Arrays", "Arrays (copy)", "Graphs"]);
    const copy = r.edit.topics[1];
    expect(copy.id).toBeUndefined();
    expect(copy.subtopics[0].id).toBeUndefined();
    expect(copy.items.every((i) => i.id === undefined)).toBe(true);
    const keys = allItems(r.edit).map((x) => x.item.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(r.newKey).toBe(copy.key);
    expect(e.topics).toHaveLength(2);
  });
  it("a_duplicated_track_saves_with_unique_topic_and_resource_ids_and_passes_validateTrack", () => {
    const e = track();
    e.topics[0].items[0].id = "abc12";
    const out = duplicateSubtopic(duplicateTopic(e, e.topics[0].key)!.edit, e.topics[0].key, e.topics[0].subtopics[0].key)!.edit;
    const saved = toTrack(out, "full-stack");
    const sectionIds = saved.topics.flatMap((t) => [t.id, ...(t.subtopics ?? []).map((s) => s.id)]);
    expect(new Set(sectionIds).size).toBe(sectionIds.length);
    const itemIds = saved.topics.flatMap((t) => [...(t.items ?? []), ...(t.subtopics ?? []).flatMap((s) => s.items ?? [])].map((i) => i.id));
    expect(new Set(itemIds).size).toBe(itemIds.length);
    expect(validateTrack(saved, { vertical: "full-stack", slug: "t" }).ok).toBe(true);
  });
  it("duplicating_a_subtopic_puts_the_copy_next_to_it_and_unknown_keys_give_null", () => {
    const e = track();
    const r = duplicateSubtopic(e, e.topics[0].key, e.topics[0].subtopics[0].key)!;
    expect(r.edit.topics[0].subtopics.map((s) => s.title)).toEqual(["Window", "Window (copy)"]);
    expect(duplicateSubtopic(e, "x", "y")).toBeNull();
    expect(duplicateTopic(e, "x")).toBeNull();
  });
  it("a_copy_title_never_goes_over_the_120_character_limit", () => {
    const e = track();
    e.topics[0].title = "t".repeat(120);
    expect(duplicateTopic(e, e.topics[0].key)!.edit.topics[1].title.length).toBeLessThanOrEqual(120);
  });
});

describe("track csv", () => {
  it("a_description_that_looks_like_a_formula_is_exported_with_a_quote_and_imported_without_it", () => {
    const e = track();
    e.topics[0].items[0].description = "=HYPERLINK(1)";
    const csv = trackToCsv(e);
    expect(csv).toContain(",'=HYPERLINK(1)");
    const r = importTrackCsv({ title: "T", summary: "", topics: [] }, csv);
    expect(r.edit.topics[0].items[0].description).toBe("=HYPERLINK(1)");
  });
  it("exports_every_resource_with_its_topic_and_subtopic_and_imports_back_into_an_empty_track", () => {
    const e = track();
    e.topics[0].items[0].description = 'Line one,\n"two"';
    e.topics[0].items[0].difficulty = "easy";
    const csv = trackToCsv(e);
    expect(csv.split("\n")[0]).toBe("topic,subtopic,type,title,url,difficulty,description");
    expect(csv.trim().split("\n")).toHaveLength(5);
    const blank: EditTrack = { title: "T", summary: "", topics: [] };
    const r = importTrackCsv(blank, csv);
    expect(r.bad).toEqual([]);
    expect(r.added).toBe(4);
    expect(r.edit.topics.map((t) => t.title)).toEqual(["Arrays", "Graphs"]);
    expect(r.edit.topics[0].subtopics[0].items[0].title).toBe("w1");
    expect(r.edit.topics[0].items[0]).toMatchObject({ difficulty: "easy", description: 'Line one, "two"' });
    expect(valid(r.edit).ok).toBe(true);
  });
  it("import_adds_to_matching_topics_ignoring_letter_case_and_never_touches_existing_resources", () => {
    const e = track();
    const before = JSON.stringify(e);
    const r = importTrackCsv(e, `topic,subtopic,type,title,url\narrays,,link,New one,https://example.com/new\nARRAYS,window,video,Vid,${VIDEO}\nSystems,Caching,link,Cache,https://example.com/cache`);
    expect(r.edit.topics).toHaveLength(3);
    expect(titles(r.edit.topics[0].items)).toEqual(["a1", "a2", "New one"]);
    expect(titles(r.edit.topics[0].subtopics[0].items)).toEqual(["w1", "Vid"]);
    expect(r.created).toEqual(["Systems", "Systems › Caching"]);
    expect(csvImportSummary(r)).toBe("3 resources added; 2 new sections created.");
    expect(JSON.stringify(e)).toBe(before);
  });
  it("bad_rows_are_listed_with_their_line_and_reason", () => {
    const r = importTrackCsv(track(), `topic,subtopic,type,title,url,difficulty\n,,link,No topic,https://example.com/1\nA,,link,,https://example.com/2\nA,,link,Http,http://example.com/3\nA,,video,Vid,https://example.com/4\nA,,link,Hard?,https://example.com/5,impossible\nA,,movie,Type,https://example.com/6\nA,,link,Dup,https://example.com/a1`);
    expect(r.added).toBe(0);
    expect(r.bad.map((b) => [b.line, b.reason])).toEqual([
      [2, "no topic"],
      [3, "no title"],
      [4, "the link must be a full https:// link"],
      [5, "a video needs a YouTube video or playlist link"],
      [6, "the difficulty must be easy, medium or hard"],
      [7, 'the type must be "link" or "video"'],
      [8, "this link is already in the track or earlier in the file"],
    ]);
  });
  it("the_template_imports_cleanly_into_a_track_that_validates", () => {
    const r = importTrackCsv({ title: "T", summary: "", topics: [] }, TRACK_CSV_TEMPLATE);
    expect(r.bad).toEqual([]);
    expect(r.added).toBe(2);
    expect(valid(r.edit).ok).toBe(true);
  });
  it("a_row_without_a_type_is_a_video_only_for_youtube_links", () => {
    const r = importTrackCsv({ title: "T", summary: "", topics: [] }, `A,,,Vid,${VIDEO}\nA,,,Page,https://example.com/p`);
    expect(r.edit.topics[0].items.map((i) => i.type)).toEqual(["video", "link"]);
  });
});
