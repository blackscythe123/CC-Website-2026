import { describe, expect, it, vi } from "vitest";
import { createPeopleDirectory, shownName, type BatchResult } from "./peopleDirectory";
import { lookupProfiles, parseLookupLogins, MAX_LOOKUP_LOGINS } from "./peopleLookup";
import { TtlCache } from "./ttlCache";

const manual = () => {
  const jobs: (() => void)[] = [];
  return { schedule: (run: () => void) => void jobs.push(run), runAll: () => jobs.splice(0).forEach((j) => j()) };
};
const tick = () => new Promise((r) => setTimeout(r, 0));

describe("a_login_is_shown_with_its_real_name_when_one_is_known", () => {
  it("shows_the_name_but_never_repeats_the_login_as_a_name", () => {
    expect(shownName("sam", { name: "Sam Rao" })).toBe("Sam Rao");
    expect(shownName("sam", { name: "SAM" })).toBeUndefined();
    expect(shownName("sam", { name: "  " })).toBeUndefined();
    expect(shownName("sam", null)).toBeUndefined();
    expect(shownName("sam", undefined)).toBeUndefined();
  });
});

describe("names_are_looked_up_in_one_batch_and_remembered_for_the_session", () => {
  it("many_people_on_screen_cost_one_request_and_a_second_ask_costs_none", async () => {
    const fetchBatch = vi.fn(async (l: string[]): Promise<BatchResult> => Object.fromEntries(l.map((x) => [x, { name: `Name ${x}` }])));
    const m = manual();
    const dir = createPeopleDirectory(fetchBatch, { schedule: m.schedule });
    for (const l of ["Ann", "@bob", "ann", "cy"]) dir.request(l);
    expect(dir.get("ann")).toBeUndefined();
    m.runAll();
    await tick();
    expect(fetchBatch).toHaveBeenCalledTimes(1);
    expect(fetchBatch.mock.calls[0][0]).toEqual(["ann", "bob", "cy"]);
    expect(dir.get("ANN")?.name).toBe("Name ann");
    dir.request("ann");
    m.runAll();
    await tick();
    expect(fetchBatch).toHaveBeenCalledTimes(1);
  });

  it("a_large_list_is_split_into_batches_the_server_accepts", async () => {
    const fetchBatch = vi.fn(async (): Promise<BatchResult> => ({}));
    const m = manual();
    const dir = createPeopleDirectory(fetchBatch, { schedule: m.schedule, batchSize: 2 });
    ["a1", "b1", "c1", "d1", "e1"].forEach((l) => dir.request(l));
    m.runAll();
    await tick();
    expect(fetchBatch.mock.calls.map((c) => (c as unknown as string[][])[0].length)).toEqual([2, 2, 1]);
  });

  it("a_failed_lookup_is_not_hammered_but_is_tried_again_later", async () => {
    let t = 0;
    const fetchBatch = vi.fn(async (): Promise<BatchResult> => {
      throw new Error("down");
    });
    const m = manual();
    const dir = createPeopleDirectory(fetchBatch, { schedule: m.schedule, now: () => t });
    dir.request("ann");
    m.runAll();
    await tick();
    dir.request("ann");
    m.runAll();
    await tick();
    expect(fetchBatch).toHaveBeenCalledTimes(1);
    t = 61_000;
    dir.request("ann");
    m.runAll();
    await tick();
    expect(fetchBatch).toHaveBeenCalledTimes(2);
  });

  it("subscribers_hear_when_names_arrive_and_a_seeded_name_survives_an_empty_lookup", async () => {
    const m = manual();
    const dir = createPeopleDirectory(async () => ({ ann: null }), { schedule: m.schedule });
    const heard = vi.fn();
    dir.subscribe(heard);
    dir.seed("Ann", { name: "Ann Applicant" });
    expect(heard).toHaveBeenCalledTimes(1);
    dir.request("ann");
    m.runAll();
    await tick();
    expect(heard).toHaveBeenCalledTimes(2);
    expect(dir.get("ann")?.name).toBe("Ann Applicant");
  });
});

describe("the_name_lookup_only_asks_github_about_real_looking_logins", () => {
  it("bad_and_repeated_logins_are_dropped_and_the_list_is_capped", () => {
    expect(parseLookupLogins({ logins: ["@Ann", "ann", "bad name", "x/../y", 5, "", "ok_1"] })).toEqual(["ann", "ok_1"]);
    expect(parseLookupLogins(null)).toEqual([]);
    expect(parseLookupLogins({ logins: "ann" })).toEqual([]);
    const many = Array.from({ length: 200 }, (_, i) => `user${i}`);
    expect(parseLookupLogins({ logins: many })).toHaveLength(MAX_LOOKUP_LOGINS);
  });

  it("names_come_from_profiles_unknown_accounts_are_null_and_outages_are_left_out", async () => {
    const cache = new TtlCache<{ name?: string; avatarUrl?: string } | null>(1000, 10);
    const fetchProfile = vi.fn(async (login: string) => {
      if (login === "ghost") return "not_found" as const;
      if (login === "boom") throw new Error("rate limited");
      return { name: login === "noname" ? null : "Real Name", avatar_url: `https://a/${login}` };
    });
    const out = await lookupProfiles(["ann", "ghost", "boom", "noname"], fetchProfile, "tok", cache);
    expect(out.ann).toEqual({ name: "Real Name", avatarUrl: "https://a/ann" });
    expect(out.ghost).toBeNull();
    expect("boom" in out).toBe(false);
    expect(out.noname?.name).toBeUndefined();
    await lookupProfiles(["ann"], fetchProfile, "tok", cache);
    expect(fetchProfile.mock.calls.filter((c) => c[0] === "ann")).toHaveLength(1);
  });
});
