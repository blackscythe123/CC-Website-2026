import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { sectionStatus, switchLabel } from "./sectionStatus";

// Owner decision 2026-12-03: "About" meant two different things (the card tagline and an About block on the
// site), and nobody could tell whether a section they edited would show. Every section form now says it.
describe("a section form's on/off status", () => {
  it("a_section_form_says_whether_it_is_shown_on_the_site", () => {
    expect(sectionStatus({ type: "projects", sections: [{ type: "projects" }], site: "web.ssncc.in", canSwitch: true })).toMatchObject({ on: true });
    const off = sectionStatus({ type: "events", sections: [{ type: "projects" }], site: "web.ssncc.in", canSwitch: true });
    expect(off.on).toBe(false);
    expect(off.text).toContain("web.ssncc.in");
    expect(off.text).toMatch(/switch/i);
    // Someone who can't switch sections is told who can.
    expect(sectionStatus({ type: "events", sections: [], site: "web.ssncc.in", canSwitch: false }).text).toMatch(/Head/);
    // Unknown list (still loading or unreadable): no claim either way.
    expect(sectionStatus({ type: "events", sections: undefined, site: "web.ssncc.in", canSwitch: true }).on).toBeNull();
  });

  it("the_about_switch_and_form_name_what_they_control", () => {
    const about = sectionStatus({ type: "about", sections: [], site: "arvr.ssncc.in", canSwitch: true });
    expect(about.text).toMatch(/tagline/i);
    expect(about.text).toMatch(/always/i);
    expect(switchLabel("about")).toMatch(/About block/);
    const editor = readFileSync(join(__dirname, "AboutEditor.tsx"), "utf8");
    expect(editor).toContain("Card tagline");
    expect(editor).toContain("About block on your site");
    const panel = readFileSync(join(__dirname, "ManagePanels.tsx"), "utf8");
    expect(panel).toContain("switchLabel(");
    expect(panel).toContain("Name in the menu");
    expect(panel).toContain("Heading on the page");
  });

  it("every_section_editor_shows_its_status", () => {
    const page = readFileSync(join(__dirname, "../../app/admin/sections/page.tsx"), "utf8");
    expect(page).toContain("<SectionStatusLine");
    // The list is read for everyone who edits a section, not only for Heads.
    expect(page).not.toMatch(/if \(!scope \|\| !manage\) return;/);
  });
});
