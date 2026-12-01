import { describe, expect, it } from "vitest";
import { clubPickerPeople, matchPeople, orderPeople } from "./pickerPeople";

describe("person picker (owner decision 2026-12-02)", () => {
  const roles = {
    vertical_heads: { "full-stack": ["Hana"], "ai-ml": [] },
    deputies: { "full-stack": ["dev"], cybersecurity: ["Ann"] },
    members: { "ai-ml": ["zed", "Ann"], "full-stack": ["bob"] },
    pr_heads: ["prq"],
  };

  it("club_access_lists_everyone_heads_first_then_deputies_members_and_pr_heads", () => {
    expect(clubPickerPeople(roles).map((p) => `${p.role}:${p.login}`)).toEqual(["Head:Hana", "Deputy:Ann", "Deputy:dev", "Member:bob", "Member:zed", "PR Head:prq"]);
  });

  it("a_person_in_two_verticals_shows_once_with_their_highest_role_and_both_verticals", () => {
    const ann = clubPickerPeople(roles).find((p) => p.login === "Ann");
    expect(ann).toEqual({ login: "Ann", role: "Deputy", verticals: ["cybersecurity", "ai-ml"] });
  });

  it("people_who_already_have_access_are_left_out", () => {
    expect(clubPickerPeople(roles, ["hana", "PRQ"]).map((p) => p.login)).toEqual(["Ann", "dev", "bob", "zed"]);
  });

  it("vertical_pickers_put_deputies_before_members", () => {
    expect(orderPeople([{ login: "m1", role: "Member" }, { login: "d1", role: "Deputy" }]).map((p) => p.login)).toEqual(["d1", "m1"]);
  });

  it("search_matches_login_name_role_or_vertical", () => {
    const people = clubPickerPeople(roles);
    expect(matchPeople(people, "@han").map((p) => p.login)).toEqual(["Hana"]);
    expect(matchPeople(people, "bobby", { bob: "Bobby Tables" }).map((p) => p.login)).toEqual(["bob"]);
    expect(matchPeople(people, "cyber", {}, (v) => (v === "cybersecurity" ? "Cyber Security" : v)).map((p) => p.login)).toEqual(["Ann"]);
    expect(matchPeople(people, "pr head").map((p) => p.login)).toEqual(["prq"]);
  });
});
