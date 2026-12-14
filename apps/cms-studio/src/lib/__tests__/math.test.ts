import { describe, expect, it } from "vitest";
import { remark } from "remark";
import html from "remark-html";
import { extractEmbeds, injectEmbeds } from "@coding-club/content-render";
import { extractMath, injectMath } from "@coding-club/content-render/math";
import { renderArticlePreview } from "@/lib/renderPreview";

// Bug 2026-12-10 (reported by the AI/ML team): posts showed $x^2$ and $$...$$ as raw text everywhere.

/** What a reader sees: KaTeX keeps the source TeX in a hidden <annotation> for screen readers. */
const visible = (h: string) => h.replace(/<annotation[\s\S]*?<\/annotation>/g, "");

/** The portals' own pipeline (apps/*-portal/src/lib/posts.ts). */
async function portalHtml(md: string): Promise<string> {
  const { markdown: withoutEmbeds, embeds } = extractEmbeds(md);
  const { markdown: renderable, math } = extractMath(withoutEmbeds);
  const out = await remark().use(html).process(renderable);
  return injectMath(injectEmbeds(out.toString(), embeds), math);
}

const POST = [
  "Energy is $E = mc^2$ and the loss is $L_{i} = -\\log p_i$.",
  "",
  "$$",
  "\\sum_{k=1}^{n} k = \\frac{n(n+1)}{2}",
  "$$",
  "",
  "Softmax on one line: $$\\sigma(z)_j = \\frac{e^{z_j}}{\\sum_k e^{z_k}}$$",
].join("\n");

describe("math in posts", () => {
  it("a_post_with_math_shows_equations_not_raw_text_on_the_sites", async () => {
    const out = await portalHtml(POST);
    expect(out).toContain('class="katex"');
    expect(out).toContain('<div class="cc-math cc-math-display"><span class="katex-display">');
    expect(out).toContain("<math"); // MathML for screen readers
    expect(visible(out)).not.toMatch(/\$E = mc\^2\$|\\frac|CCMATH/);
    expect((out.match(/class="katex"/g) ?? []).length).toBe(4);
  });

  it("a_post_with_math_shows_equations_not_raw_text_in_the_studio_preview", () => {
    const out = renderArticlePreview(POST);
    expect((out.match(/class="katex"/g) ?? []).length).toBe(4);
    expect(visible(out)).not.toMatch(/\\frac|CCMATH/);
  });

  it("underscores_and_stars_inside_a_formula_are_not_read_as_markdown", async () => {
    const out = await portalHtml("Here $a_1 * b_2 * c_3$ stays math.");
    expect(out).not.toContain("<em>");
    expect(out).toContain('class="katex"');
  });

  it("prices_and_dollar_signs_in_prose_stay_plain_text", async () => {
    for (const text of ["Tickets cost $5 and $10 at the door.", "It was $ 20 or $30.", "Only $5.", "Pay \\$5 now and \\$6 later."]) {
      const out = await portalHtml(text);
      expect(out, text).not.toContain("katex");
      expect(out, text).toContain("$");
    }
  });

  it("dollar_signs_in_code_are_never_math", async () => {
    const md = ["Run `echo $HOME and $PATH` here.", "", "```bash", "echo $HOME $PATH", "$$", "x", "$$", "```", "", "    $a$ indented code"].join("\n");
    const out = await portalHtml(md);
    expect(out).not.toContain("katex");
    expect(out).toContain("echo $HOME and $PATH");
    expect(out).toContain("echo $HOME $PATH");
  });

  it("a_broken_formula_shows_in_red_and_the_rest_of_the_post_still_renders", async () => {
    const out = await portalHtml("Before $\\frac{1}{$ after.\n\nNext paragraph $x^2$.");
    expect(out).toContain("Next paragraph");
    expect(out).toContain('class="katex"');
    expect(out).toMatch(/katex-error|cc-math/);
  });

  it("a_formula_cannot_inject_links_or_html", async () => {
    const out = await portalHtml("$\\href{javascript:alert(1)}{click}$ and $\\htmlClass{x}{y}$ and $<script>alert(1)</script>$");
    expect(out).not.toMatch(/<a[\s>]|href=|<script/i);
    expect(visible(out)).not.toContain("javascript:");
  });

  it("author_text_cannot_forge_a_math_token", async () => {
    const forged = "CCMATH000000000000Q0Z";
    const out = await portalHtml(`${forged} and $x$`);
    expect(out).toContain(forged);
  });

  it("youtube_players_and_math_work_in_the_same_post", async () => {
    const out = await portalHtml("$x$\n\nhttps://youtu.be/dQw4w9WgXcQ\n\n$$y$$");
    expect(out).toContain("youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect((out.match(/class="katex"/g) ?? []).length).toBe(2);
  });

  // Bug 2026-12-14 (AI/ML team): a formula pasted from ChatGPT as \[ ... \] showed as "[ P(\hat{Y}...) ]".
  it("latex_bracket_formulas_from_chatgpt_render_like_dollar_ones", async () => {
    const md = [
      "Mathematically, for a classification model, we can express ideal top-label calibration as:",
      "",
      "\\[",
      "P(\\hat{Y}=Y\\mid \\hat{P}_{max}=p)\\approx p",
      "\\]",
      "",
      "Inline \\(x^2\\) and one line \\[\\sum_k k\\] too.",
    ].join("\n");
    for (const out of [await portalHtml(md), await renderArticlePreview(md)]) {
      expect(out).toContain('<div class="cc-math cc-math-display">');
      expect((out.match(/class="katex"/g) ?? []).length).toBe(3);
      expect(visible(out)).not.toMatch(/\\hat|\[\s*P\(|\\\(|CCMATH/);
    }
  });

  it("escaped_or_code_brackets_stay_text", async () => {
    const out = await portalHtml("A link [text](https://example.com), an escaped \\\\[x\\\\] and `\\(code\\)`.\n\n```\n\\[\nnot math\n\\]\n```");
    expect(out).not.toContain('class="katex"');
    expect(out).toContain('href="https://example.com"');
    expect(out).toContain("not math");
  });
});
