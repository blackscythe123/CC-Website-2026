import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Bug (PR #66, 2026-12-01): a request merged on GitHub stayed in the Studio's list and Withdraw only showed
// "already closed". The server now answers code "closed" (see __integration__/sections.test.ts); the list must
// drop the card on that answer from both Publish and Withdraw.
describe("requests closed elsewhere", () => {
  it("publish_and_withdraw_drop_a_request_that_is_already_closed", () => {
    const src = readFileSync(join(__dirname, "RequestsList.tsx"), "utf8");
    const publish = src.slice(src.indexOf("const publish = async"), src.indexOf("const withdraw = async"));
    const withdraw = src.slice(src.indexOf("const withdraw = async"));
    expect(publish).toMatch(/data\.code === "closed"\)[\s\S]{0,300}onChanged\(r\.pullNumber/);
    expect(withdraw).toMatch(/data\.code === "closed"\)[\s\S]{0,300}onChanged\(gone/);
  });
});
