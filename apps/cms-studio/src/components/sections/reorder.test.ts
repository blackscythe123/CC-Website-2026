import { describe, expect, it } from "vitest";
import { isOrdered, nextOrder, orderOf, planMove, sortForPortal, stageOrders, type OrderEntry } from "./reorder";
import { stageSave, type Tray } from "./tray";
import { TYPE_FORMS, buildFrontmatter, formFromItem } from "./sectionForms";
import { SECTION_TYPES } from "@coding-club/content-schema/sections";

const e = (slug: string, fm: Record<string, unknown>): OrderEntry => ({ slug, fm });
const apply = (list: OrderEntry[], plan: Record<string, number>) => list.map((x) => e(x.slug, { ...x.fm, ...(plan[x.slug] !== undefined ? { order: plan[x.slug] } : {}) }));

describe("which sections can be reordered", () => {
  it("every_section_type_with_an_order_field_gets_move_buttons_and_no_typed_order_box", () => {
    const forms = TYPE_FORMS as Record<string, { fields: { key: string; hidden?: boolean }[] }>;
    const withOrder = Object.keys(forms).filter((t) => forms[t].fields.some((f) => f.key === "order"));
    expect(withOrder.sort()).toEqual(["find-people", "hall-of-fame", "people", "senior-tapes"]);
    for (const t of withOrder) {
      expect(isOrdered(t)).toBe(true);
      expect(forms[t].fields.find((f) => f.key === "order")!.hidden).toBe(true);
    }
    for (const t of Object.keys(SECTION_TYPES)) if (!withOrder.includes(t)) expect(isOrdered(t)).toBe(false);
  });

  it("an_existing_order_value_survives_editing_an_item_even_though_the_box_is_gone", () => {
    const form = formFromItem("people", { name: "A", role: "Lead", order: 30 }, "");
    expect(buildFrontmatter("people", form).order).toBe(30);
  });
});

describe("sorting matches the portals", () => {
  it("people_sort_by_order_then_name", () => {
    const s = sortForPortal("people", [e("b", { name: "Zed", order: 10 }), e("c", { name: "Amy" }), e("a", { name: "Bob", order: 10 })]);
    expect(s.map((x) => x.slug)).toEqual(["a", "b", "c"]);
  });
  it("tapes_and_find_people_sort_by_order_then_title", () => {
    expect(sortForPortal("senior-tapes", [e("x", { title: "B", order: 5 }), e("y", { title: "A", order: 5 })]).map((x) => x.slug)).toEqual(["y", "x"]);
    expect(sortForPortal("find-people", [e("x", { title: "B" }), e("y", { title: "A", order: 1 })]).map((x) => x.slug)).toEqual(["y", "x"]);
  });
  it("hall_of_fame_sorts_by_order_then_newest_year_then_name_then_slug", () => {
    const s = sortForPortal("hall-of-fame", [
      e("a", { team: "Zeta", year: "2025", people: [{ name: "q" }] }),
      e("b", { team: "Alpha", year: "2025", people: [{ name: "q" }] }),
      e("c", { team: "Zeta", year: "2026", people: [{ name: "q" }] }),
      e("d", { team: "Zeta", year: "2026", order: 1, people: [{ name: "q" }] }),
    ]);
    expect(s.map((x) => x.slug)).toEqual(["d", "c", "b", "a"]);
  });
  it("a_missing_order_counts_as_100", () => {
    expect(orderOf({})).toBe(100);
    expect(orderOf({ order: 7 })).toBe(7);
  });
});

describe("moving", () => {
  const list = [e("a", { name: "A", order: 10 }), e("b", { name: "B", order: 20 }), e("c", { name: "C", order: 30 })];
  it("moving_down_swaps_only_the_two_neighbours_order_values", () => {
    expect(planMove("people", list, "a", 1)).toEqual({ a: 20, b: 10 });
  });
  it("moving_up_swaps_only_the_two_neighbours_order_values", () => {
    expect(planMove("people", list, "c", -1)).toEqual({ c: 20, b: 30 });
  });
  it("the_first_cannot_move_up_and_the_last_cannot_move_down", () => {
    expect(planMove("people", list, "a", -1)).toBeNull();
    expect(planMove("people", list, "c", 1)).toBeNull();
  });
  it("tied_orders_are_renumbered_so_the_move_really_happens", () => {
    const tied = [e("a", { name: "A" }), e("b", { name: "B" }), e("c", { name: "C" })];
    const plan = planMove("people", tied, "a", 1)!;
    expect(sortForPortal("people", apply(tied, plan)).map((x) => x.slug)).toEqual(["b", "a", "c"]);
  });
  it("a_swap_that_would_lose_to_a_tie_falls_back_to_renumbering", () => {
    const l = [e("a", { name: "A", order: 10 }), e("b", { name: "B", order: 20 }), e("x", { name: "X", order: 20 })];
    const plan = planMove("people", l, "b", -1)!;
    expect(sortForPortal("people", apply(l, plan)).map((x) => x.slug)).toEqual(["b", "a", "x"]);
  });
  it("new_items_go_last", () => {
    expect(nextOrder(list)).toBe(40);
    expect(nextOrder([])).toBe(10);
    expect(nextOrder([e("z", { order: 999 })])).toBe(999);
  });
});

describe("staging a move", () => {
  const pub = (slug: string, order: number) => ({ slug, frontmatter: { name: slug.toUpperCase(), role: "r", order } as Record<string, unknown>, body: "", fingerprint: `fp-${slug}-${order}` });
  const a = pub("a", 10);
  const b = pub("b", 20);
  const mv = (tray: Tray, plan: Record<string, number>) =>
    stageOrders(
      tray,
      [a, b].filter((p) => plan[p.slug] !== undefined).map((p) => ({ slug: p.slug, title: p.slug.toUpperCase(), order: plan[p.slug], published: p }))
    );

  it("a_move_stages_edits_only_for_items_whose_order_changed", () => {
    const t = mv([], { a: 20, b: 10 });
    expect(t.map((c) => [c.slug, c.op, c.frontmatter?.order])).toEqual([["a", "edit", 20], ["b", "edit", 10]]);
    expect(t[0].base).toBe("fp-a-10");
  });
  it("moving_back_to_the_original_order_leaves_nothing_in_the_tray", () => {
    expect(mv(mv([], { a: 20, b: 10 }), { a: 10, b: 20 })).toEqual([]);
  });
  it("moving_back_keeps_other_edits_the_person_made_to_that_item", () => {
    let t: Tray = stageSave([], { slug: "a", title: "A", frontmatter: { ...a.frontmatter, role: "changed" }, body: "" }, true, a.fingerprint);
    t = mv(t, { a: 20, b: 10 });
    t = mv(t, { a: 10, b: 20 });
    expect(t).toHaveLength(1);
    expect(t[0].frontmatter).toMatchObject({ role: "changed", order: 10 });
  });
  it("moving_an_item_that_has_no_order_back_removes_the_order_again", () => {
    const n = { slug: "n", frontmatter: { name: "N", role: "r" } as Record<string, unknown>, body: "", fingerprint: "fp-n" };
    let t = stageOrders([], [{ slug: "n", title: "N", order: 10, published: n }]);
    expect(t[0].frontmatter?.order).toBe(10);
    t = stageOrders(t, [{ slug: "n", title: "N", order: 100, published: n }]);
    expect(t).toEqual([]);
  });
  it("moving_a_staged_new_item_keeps_it_a_new_item", () => {
    const t0 = stageSave([], { slug: "z", title: "Z", frontmatter: { name: "Z", role: "r", order: 40 }, body: "" }, false);
    const t = stageOrders(t0, [{ slug: "z", title: "Z", order: 20 }]);
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({ op: "add", frontmatter: { order: 20 } });
  });
});
