import { describe, expect, it } from "vitest";
import { fingerprint, unchangedSince } from "@/lib/hooks/useStudioState";
import { boardsSnapshot, fromData, withCsvRows, withoutBoard } from "./LeaderboardEditor";
import { emptyForm, formFromItem } from "./sectionForms";
import {
  choiceFromSearch,
  ciStateFromMessage,
  configSaveState,
  contentKey,
  hasOpenConfigRequest,
  imageProblem,
  nextDraft,
  prHeadsChanged,
  PUBLISH_REREAD_DELAYS_MS,
  sentence,
  shouldAutoRefresh,
  stageLogin,
  switchLosesWork,
} from "./sectionsState";

const board = {
  version: 1 as const,
  boards: [{ id: "fall", title: "Fall", period: "2026", unit: "points", status: "active" as const, entries: [{ id: "asha", name: "Asha", score: 10 }] }],
};

describe("save_as_a_request_is_disabled_until_something_changed", () => {
  it("an untouched leaderboard equals what was loaded, an edit does not, and putting it back does", () => {
    const loaded = boardsSnapshot(fromData(board as never));
    expect(boardsSnapshot(fromData(board as never))).toBe(loaded);
    const edited = fromData(board as never);
    edited[0].entries[0].scoreText = "11";
    expect(boardsSnapshot(edited)).not.toBe(loaded);
    edited[0].entries[0].scoreText = "10";
    expect(boardsSnapshot(edited)).toBe(loaded);
  });
  it("an empty create form is unchanged; typing a title is a change; the same item loaded is unchanged", () => {
    expect(unchangedSince(emptyForm("events"), emptyForm("events"))).toBe(true);
    const typed = emptyForm("events");
    typed.values.title = "Hack night";
    expect(unchangedSince(emptyForm("events"), typed)).toBe(false);
    const fm = { title: "Orientation", date: "2026-12-02", venue: "Hall" };
    expect(fingerprint(formFromItem("events", fm, "Hi"))).toBe(fingerprint(formFromItem("events", { ...fm }, "Hi")));
  });
  it("the opening state of the paste box is not a change", () => {
    const a = fromData(board as never);
    const b = fromData(board as never);
    b[0].csvOpen = true;
    b[0].csvMessage = "x";
    expect(boardsSnapshot(a)).toBe(boardsSnapshot(b));
  });
});

describe("removing_a_board_or_pasting_rows_can_be_undone", () => {
  it("removing a board changes the content and the kept copy restores it exactly", () => {
    const before = fromData(board as never);
    const after = withoutBoard(before, 0);
    expect(after).toHaveLength(0);
    expect(boardsSnapshot(after)).not.toBe(boardsSnapshot(before));
    expect(boardsSnapshot(before)).toBe(boardsSnapshot(fromData(board as never)));
  });
  it("pasted rows replace the board's rows, and the old list is untouched so it can come back", () => {
    const before = fromData(board as never);
    const filled = withCsvRows({ ...before[0], csv: "Ravi,95\nMia,80" })!;
    expect(filled.board.entries.map((e) => e.name)).toEqual(["Ravi", "Mia"]);
    expect(before[0].entries.map((e) => e.name)).toEqual(["Asha"]);
    expect(withCsvRows({ ...before[0], csv: "nothing here" })).toBeNull();
  });
});

describe("unsaved_work_is_never_thrown_away_without_asking", () => {
  it("changing the vertical loses an open editor, unsaved sections or unsaved access; type and team only an editor", () => {
    const none = { editor: false, config: false, access: false };
    expect(switchLosesWork("scope", none)).toBe(false);
    expect(switchLosesWork("scope", { ...none, config: true })).toBe(true);
    expect(switchLosesWork("scope", { ...none, access: true })).toBe(true);
    expect(switchLosesWork("type", { ...none, config: true })).toBe(false);
    expect(switchLosesWork("type", { ...none, editor: true })).toBe(true);
    expect(switchLosesWork("team", { ...none, editor: true })).toBe(true);
    expect(switchLosesWork("cancel", { ...none, editor: true })).toBe(true);
  });
  it("the list is re-read only when scope, type or team change (never for a re-render or a toast)", () => {
    expect(contentKey("ai-ml", "events", "", false)).toBe("ai-ml/events/");
    expect(contentKey("club", "people", "", true)).toBeNull();
    expect(contentKey("club", "people", "pr", true)).toBe("club/people/pr");
    expect(contentKey("", "events", "", false)).toBeNull();
  });
});

describe("a_fresh_read_never_wipes_an_unsaved_access_draft", () => {
  const saved = { events: ["m1"] };
  it("untouched draft follows new data; edited draft is kept; another vertical always resets", () => {
    expect(nextDraft({ draft: saved, previousSaved: saved, saved: { events: ["m1", "m2"] }, sameVertical: true })).toEqual({ events: ["m1", "m2"] });
    const edited = { events: ["m1", "d1"] };
    expect(nextDraft({ draft: edited, previousSaved: saved, saved: { events: [] }, sameVertical: true })).toBe(edited);
    expect(nextDraft({ draft: edited, previousSaved: saved, saved: { events: [] }, sameVertical: false })).toEqual({ events: [] });
  });
});

describe("a_saved_sections_list_cannot_be_saved_twice_while_its_request_is_open", () => {
  it("open request or settling after publish: Save is off and says why; otherwise it follows 'changed'", () => {
    expect(configSaveState({ changed: true, requestOpen: true, settling: false })).toEqual({ disabled: true, dirty: false, hint: "Saved as a request. Publish it above." });
    expect(configSaveState({ changed: true, requestOpen: false, settling: true }).disabled).toBe(true);
    expect(configSaveState({ changed: true, requestOpen: false, settling: false })).toMatchObject({ disabled: false, dirty: true, hint: "Unsaved changes" });
    expect(configSaveState({ changed: false, requestOpen: false, settling: false })).toMatchObject({ disabled: true, dirty: false, hint: null });
  });
  it("only a sections request for the same vertical counts", () => {
    const reqs = [{ check: { ok: true, kind: "config", scope: "ai-ml" } }, { check: { ok: true, kind: "content", scope: "full-stack" } }, { check: { ok: false } }];
    expect(hasOpenConfigRequest(reqs, "ai-ml")).toBe(true);
    expect(hasOpenConfigRequest(reqs, "full-stack")).toBe(false);
  });
});

describe("lists_are_read_again_after_publish_because_github_lags", () => {
  it("a delayed second look exists and ends within half a minute", () => {
    expect(PUBLISH_REREAD_DELAYS_MS.length).toBeGreaterThanOrEqual(2);
    expect(Math.max(...PUBLISH_REREAD_DELAYS_MS)).toBeLessThanOrEqual(30_000);
  });
});

describe("waiting_requests_refresh_by_themselves_and_stop_when_none_waits", () => {
  it("auto refresh while any request waits for checks", () => {
    expect(shouldAutoRefresh([{ ci: "ready" }, { ci: "waiting" }])).toBe(true);
    expect(shouldAutoRefresh([{ ci: "ready" }, { ci: "failed" }])).toBe(false);
    expect(shouldAutoRefresh([])).toBe(false);
  });
  it("the check message decides the state in one place", () => {
    expect(ciStateFromMessage(null)).toBe("ready");
    expect(ciStateFromMessage("The site checks are still running for this version")).toBe("waiting");
    expect(ciStateFromMessage("The site checks failed for this version")).toBe("failed");
  });
});

describe("pr_heads_are_staged_like_access", () => {
  it("adding checks the name and ignores duplicates in any letter case", () => {
    expect(stageLogin(["Asha"], "@ravi")).toEqual({ list: ["Asha", "ravi"], problem: null });
    expect(stageLogin(["Asha"], "asha").problem).toMatch(/already/);
    expect(stageLogin([], "not a name!").problem).toMatch(/username/);
  });
  it("order and letter case don't make a change", () => {
    expect(prHeadsChanged(["A", "b"], ["B", "a"])).toBe(false);
    expect(prHeadsChanged(["a"], [])).toBe(true);
  });
});

describe("type_and_team_live_in_the_address", () => {
  it("takes ?type= and ?team= when allowed, else the first one", () => {
    expect(choiceFromSearch("?scope=ai-ml&type=projects", "type", ["events", "projects"])).toBe("projects");
    expect(choiceFromSearch("?type=nonsense", "type", ["events", "projects"])).toBe("events");
    expect(choiceFromSearch("", "team", ["pr", "ai-ml"])).toBe("pr");
    expect(choiceFromSearch("?team=ai-ml", "team", [])).toBe("");
  });
});

describe("error_text_is_capitalised_and_pictures_are_checked_in_plain_words", () => {
  it("capitalises the first letter", () => {
    expect(sentence("title is required")).toBe("Title is required");
    expect(sentence("")).toBe("");
  });
  it("names the problem with a picture", () => {
    expect(imageProblem("notes.pdf", 10)).toMatch(/^That file isn't a picture/);
    expect(imageProblem("big.png", 4 * 1024 * 1024)).toMatch(/^That picture is bigger than 3 MB/);
    expect(imageProblem("ok.JPG", 1000)).toBeNull();
  });
});
