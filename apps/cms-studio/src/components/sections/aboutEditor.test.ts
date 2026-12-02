import { describe, expect, it } from "vitest";
import { validateJsonSection } from "@coding-club/content-schema/sections";
import { aboutPayload } from "./AboutEditor";

describe("About editor (owner requests 2026-12-02)", () => {
  it("saves_trimmed_plain_text_and_leaves_out_empty_fields", () => {
    expect(aboutPayload({ intro: "  Line one.\r\n\r\nLine two.  " })).toEqual({ version: 1, intro: "Line one.\n\nLine two." });
    expect(aboutPayload({ tagline: " Think sharper. \r\n\r\n Solve smarter. ", heading: "  " })).toEqual({ version: 1, tagline: "Think sharper.\nSolve smarter." });
  });
  it("what_the_editor_saves_passes_the_same_schema_ci_uses", () => {
    expect(validateJsonSection("about", aboutPayload({ tagline: "Build together." })).ok).toBe(true);
    expect(validateJsonSection("about", aboutPayload({ heading: "Head", intro: "Body text." })).ok).toBe(true);
    expect(validateJsonSection("about", aboutPayload({})).ok).toBe(false);
    expect(validateJsonSection("about", aboutPayload({ tagline: "a\nb\nc\nd\ne" })).ok).toBe(false);
  });
});
