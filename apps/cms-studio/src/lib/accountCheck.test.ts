import { describe, expect, it } from "vitest";
import { canAdd, interpretCheck, typedLogin, NO_ACCOUNT_MESSAGE } from "./accountCheck";

const user = { login: "Ann", name: "Ann A", avatar_url: "https://a/ann" };

describe("add_is_only_possible_for_a_github_account_that_exists", () => {
  it("typed_text_becomes_a_lookup_only_when_it_could_be_a_username", () => {
    expect(typedLogin(" @Ann ")).toBe("Ann");
    expect(typedLogin("a")).toBe("");
    expect(typedLogin("has space")).toBe("");
    expect(typedLogin("a/b")).toBe("");
  });

  it("a_found_account_enables_add_only_for_exactly_what_is_typed", () => {
    const found = interpretCheck({ ok: true, status: 200, data: { exists: true, user } });
    expect(found.state).toBe("found");
    expect(canAdd(found, "ann", "Ann")).toBe(true);
    expect(canAdd(found, "anna", "Ann")).toBe(false);
    expect(canAdd({ state: "checking" }, "ann", "ann")).toBe(false);
    expect(canAdd({ state: "idle" }, "", undefined)).toBe(false);
  });

  it("an_unknown_account_is_missing_and_says_so_in_plain_words", () => {
    const missing = interpretCheck({ ok: true, status: 200, data: { exists: false, error: "GitHub user not found" } });
    expect(missing.state).toBe("missing");
    expect(canAdd(missing, "ghost", undefined)).toBe(false);
    expect(NO_ACCOUNT_MESSAGE).toBe("No GitHub account with that username");
  });

  it("a_rate_limit_or_outage_is_an_error_never_no_such_account", () => {
    const limited = interpretCheck({ ok: false, status: 429, data: { error: "Too many requests. Please slow down." } });
    expect(limited).toEqual({ state: "error", message: "Too many requests. Please slow down." });
    expect(interpretCheck({ ok: false, status: 502, data: {} }).state).toBe("error");
    expect(canAdd(limited, "ann", undefined)).toBe(false);
  });
});
