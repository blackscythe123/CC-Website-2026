import { expect, it } from "vitest";
import { navItemsFor } from "@/components/shell/navItems";

const ids = (role: Parameters<typeof navItemsFor>[0], verticals: string[] = []) => navItemsFor(role, verticals).map((i) => i.id);

it("superadmin sees everything", () => expect(ids("superadmin")).toEqual(["write", "reviews", "articles", "tracks", "sections", "people"]));
it("head sees articles, tracks, sections and people", () => expect(ids("vertical_head", ["ai-ml"])).toEqual(["write", "reviews", "articles", "tracks", "sections", "people"]));
it("deputy sees articles (to propose edits) and people", () => expect(ids("deputy", ["ai-ml"])).toEqual(["write", "reviews", "articles", "sections", "people"]));
it("member with a vertical sees articles and a join entry", () => expect(ids("member", ["ai-ml"])).toEqual(["write", "reviews", "articles", "sections", "join"]));
it("unassigned member gets a join entry", () => expect(ids("member", [])).toEqual(["write", "reviews", "sections", "join"]));
it("signed-out gets nothing", () => expect(navItemsFor(null, [])).toEqual([]));
it("join points at the people page", () => expect(navItemsFor("member", []).find((i) => i.id === "join")?.href).toBe("/admin/roles"));
it("the_people_item_is_called_team_and_roles_and_still_opens_the_roles_screen", () => {
  const item = navItemsFor("vertical_head", ["ai-ml"]).find((i) => i.id === "people");
  expect(item?.label).toBe("Team & roles");
  expect(item?.href).toBe("/admin/roles");
});
