import { describe, expect, it } from "vitest";
import { buildFrontmatter, emptyForm, formFromItem } from "./sectionForms";

// Owner decision 2026-12-03: each vertical project chooses whether it also shows on the main site.
describe("the project form's main-site choice", () => {
  it("a_vertical_project_shows_on_the_main_site_unless_unticked", () => {
    expect(emptyForm("projects").values.mainSite).toBe("true");
    // An older project saved before this choice existed opens ticked, so editing it never hides it by accident.
    expect(formFromItem("projects", { title: "Voxa" }, "").values.mainSite).toBe("true");
    expect(formFromItem("projects", { title: "Voxa", mainSite: false }, "").values.mainSite).toBe("false");
    const unticked = { ...emptyForm("projects"), values: { ...emptyForm("projects").values, mainSite: "false" } };
    expect(buildFrontmatter("projects", unticked).mainSite).toBe(false);
    expect(buildFrontmatter("projects", emptyForm("projects")).mainSite).toBe(true);
  });
});
