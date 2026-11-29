import { describe, expect, it } from "vitest";
import {
  changeLabel,
  parseTray,
  saveLabel,
  serializeTray,
  settleTray,
  shownItems,
  stageKey,
  stageRemove,
  stageSave,
  stagedFor,
  switchNeedsTrayNotice,
  toRequestChanges,
  traySummary,
  TRAY_MAX_CHANGES,
  TRAY_MAX_IMAGE_BYTES,
  trayImageBytes,
  trayProblem,
  unstage,
  type StagedChange,
  type Tray,
} from "./tray";

const fm = { title: "Talk" };
const save = (slug: string, onMain: boolean, tray: Tray = [], team?: string, extra: Partial<StagedChange> = {}) =>
  stageSave(tray, { slug, team, title: slug, frontmatter: fm, body: "", ...extra }, onMain);

describe("staging", () => {
  it("a_new_item_is_an_add_and_an_existing_one_an_edit", () => {
    expect(save("a", false)[0].op).toBe("add");
    expect(save("a", true)[0].op).toBe("edit");
  });

  it("editing_a_staged_change_replaces_it_and_an_edited_new_item_stays_an_add", () => {
    let t = save("a", false);
    t = save("a", false, t, undefined, { frontmatter: { title: "Changed" } });
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({ op: "add", frontmatter: { title: "Changed" } });
    let u = save("b", true);
    u = save("b", true, u, undefined, { title: "B2" });
    expect(u).toHaveLength(1);
    expect(u[0]).toMatchObject({ op: "edit", title: "B2" });
  });

  it("removing_an_item_that_was_only_staged_forgets_it_and_removing_a_published_one_stages_a_removal", () => {
    expect(stageRemove(save("a", false), { slug: "a", title: "a" }, false)).toEqual([]);
    const t = stageRemove(save("b", true), { slug: "b", title: "b" }, true);
    expect(t).toEqual([{ op: "remove", slug: "b", team: undefined, title: "b" }]);
  });

  it("the_same_slug_in_two_teams_are_two_changes", () => {
    const t = save("asha", false, save("asha", false, [], "pr"), "ai-ml");
    expect(t).toHaveLength(2);
    expect(unstage(t, stageKey("pr", "asha"))).toEqual([expect.objectContaining({ team: "ai-ml" })]);
    expect(stagedFor(t, "ai-ml", "asha")?.team).toBe("ai-ml");
    expect(stagedFor(t, undefined, "asha")).toBeUndefined();
  });

  it("undo_removes_only_that_change", () => {
    const t = save("b", true, save("a", false));
    expect(unstage(t, stageKey(undefined, "a")).map((c) => c.slug)).toEqual(["b"]);
  });
});

describe("labels", () => {
  it("say_what_will_happen_in_plain_words", () => {
    expect(changeLabel(save("a", false)[0], "event")).toBe("Add event “a”");
    expect(changeLabel(save("a", true, [], "pr")[0], "person", (t) => t.toUpperCase())).toBe("Edit person “a” · PR");
    expect(changeLabel(stageRemove([], { slug: "x", title: "X" }, true)[0], "project")).toBe("Remove project “X”");
    expect(saveLabel(1)).toBe("Save 1 change as one request");
    expect(saveLabel(3)).toBe("Save 3 changes as one request");
    expect(traySummary([...save("a", false), ...save("b", true), ...stageRemove([], { slug: "c", title: "c" }, true)])).toBe("1 added, 1 edited, 1 removed");
  });
});

describe("the list reflects the tray", () => {
  const published = [{ slug: "a" }, { slug: "b" }, { slug: "c" }];
  const describe_ = (i: { slug: string }) => ({ title: i.slug.toUpperCase(), subtitle: "" });
  const describeStaged = (c: StagedChange) => ({ title: `staged ${c.title}`, subtitle: "" });

  it("badges_new_edited_and_will_be_removed", () => {
    let t = save("n", false);
    t = save("a", true, t);
    t = stageRemove(t, { slug: "b", title: "b" }, true);
    const rows = shownItems(published, t, undefined, describe_, describeStaged);
    expect(rows.map((r) => [r.row.slug, r.row.badge])).toEqual([
      ["n", "new"],
      ["a", "edited"],
      ["b", "removed"],
      ["c", null],
    ]);
    expect(rows[0].item).toBeNull();
    expect(rows[1].row.title).toBe("staged a");
    expect(rows[2].row.title).toBe("B");
  });

  it("only_the_chosen_teams_changes_show_in_its_list", () => {
    const t = save("n", false, save("m", false, [], "pr"), "ai-ml");
    expect(shownItems([], t, "ai-ml", describe_, describeStaged).map((r) => r.row.slug)).toEqual(["n"]);
  });
});

describe("settling against a fresh read of what is published", () => {
  it("adds_that_now_exist_become_edits_and_edits_of_vanished_items_become_adds_and_dead_removals_drop", () => {
    const t: Tray = [
      ...save("a", false),
      ...save("b", true),
      ...stageRemove([], { slug: "c", title: "c" }, true),
      ...stageRemove([], { slug: "d", title: "d" }, true),
      ...save("z", false, [], "pr"),
    ];
    const settled = settleTray(t, undefined, ["a", "c"]);
    expect(settled.map((c) => [c.slug, c.op])).toEqual([
      ["a", "edit"],
      ["b", "add"],
      ["c", "remove"],
      ["z", "add"],
    ]);
  });
});

describe("size and count caps", () => {
  const img = (n: number) => [{ field: "poster" as const, filename: "a.png", base64: "x".repeat(n) }];
  it("too_many_pictures_are_refused_with_a_clear_message", () => {
    const ok = save("a", false, [], undefined, { images: img(1000) });
    expect(trayImageBytes(ok)).toBe(1000);
    expect(trayProblem(ok)).toBeNull();
    const big = save("b", false, ok, undefined, { images: img(TRAY_MAX_IMAGE_BYTES) });
    expect(trayProblem(big)).toMatch(/too big/);
  });
  it("more_than_the_most_changes_is_refused", () => {
    const many = Array.from({ length: TRAY_MAX_CHANGES + 1 }, (_, i) => save(`s${i}`, false)[0]);
    expect(trayProblem(many)).toMatch(/at most/);
    expect(trayProblem(many.slice(0, TRAY_MAX_CHANGES))).toBeNull();
  });
});

describe("what is sent", () => {
  it("builds_the_changes_list_the_server_takes", () => {
    const t = [...save("a", false, [], "pr", { images: [{ field: "photo", filename: "p.png", base64: "AA" }] }), ...stageRemove([], { slug: "b", team: "pr", title: "b" }, true)];
    expect(toRequestChanges(t, "club", "people")).toEqual([
      { target: { scope: "club", type: "people", team: "pr" }, mode: "save", slug: "a", frontmatter: fm, body: "", create: true, images: [{ field: "photo", filename: "p.png", base64: "AA" }] },
      { target: { scope: "club", type: "people", team: "pr" }, mode: "delete", slug: "b" },
    ]);
  });
});

describe("keeping the tray across a refresh", () => {
  it("round_trips_and_drops_anything_malformed", () => {
    const t = [...save("a", false, [], "pr"), ...stageRemove([], { slug: "b", title: "b" }, true)];
    expect(parseTray(serializeTray(t))).toEqual(t.map((c) => ({ ...c, ...(c.team ? {} : { team: undefined }) })).map((c) => JSON.parse(JSON.stringify(c))));
    expect(parseTray(null)).toEqual([]);
    expect(parseTray("not json")).toEqual([]);
    expect(parseTray(JSON.stringify({ v: 2, tray: t }))).toEqual([]);
    const bad = JSON.stringify({ v: 1, tray: [null, { op: "nuke", slug: "x", title: "x" }, { op: "add", slug: "y", title: "y" }, { op: "remove", slug: "ok", title: "ok" }, { op: "remove", slug: "ok", title: "dup" }] });
    expect(parseTray(bad).map((c) => c.slug)).toEqual(["ok"]);
  });
  it("switching_section_or_vertical_with_pending_changes_gets_a_notice_but_team_and_cancel_do_not", () => {
    expect(switchNeedsTrayNotice("scope", 2)).toBe(true);
    expect(switchNeedsTrayNotice("type", 1)).toBe(true);
    expect(switchNeedsTrayNotice("team", 2)).toBe(false);
    expect(switchNeedsTrayNotice("cancel", 2)).toBe(false);
    expect(switchNeedsTrayNotice("scope", 0)).toBe(false);
  });
});

describe("request labels for batches", () => {
  it("a_request_with_many_items_is_described_by_count_and_kind", async () => {
    const { requestLabel } = await import("./RequestsList");
    const base = { pullNumber: 1, title: "t", author: "a", branch: "b", headSha: "s", url: "u", createdAt: "x", ci: "ready" as const, ciMessage: null };
    const items = [{ path: "a", status: "added" }, { path: "b", status: "added" }, { path: "c", status: "removed" }];
    expect(requestLabel({ ...base, check: { ok: true, kind: "content", scope: "club", type: "people", items } })).toBe("Update 3 people in Club (2 added, 1 removed)");
    expect(requestLabel({ ...base, check: { ok: true, kind: "content", scope: "ai-ml", type: "events", slug: "a", status: "added", items: items.slice(0, 1) } })).toMatch(/^Add events? “a”/);
  });
});
