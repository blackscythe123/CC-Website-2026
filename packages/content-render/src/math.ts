import katex from "katex";

/**
 * Math in posts: `$...$` inline and `$$...$$` display (also a `$$` line, the formula, then a `$$` line).
 * The LaTeX forms ChatGPT and Overleaf paste work too: `\(...\)` inline and `\[...\]` display (also a `\[`
 * line, the formula, then a `\]` line). Markdown would otherwise drop the backslashes and show "[ ... ]".
 * Works like the YouTube embeds: extractMath swaps each formula for a plain token before markdown runs,
 * the page is rendered and sanitized as usual, then injectMath swaps the tokens for KaTeX's HTML. The
 * sanitizer never has to allow KaTeX markup, and author text can't forge a token (random per render).
 *
 * Never math: fenced or indented code, inline `code`, raw <pre>/<script>/<style>/<textarea> and comments,
 * an escaped `\$`, and prices: an opening `$` followed by a space, or a closing `$` after a space or
 * before a digit ("$5 and $10" stays text).
 */
export interface MathSet {
  token: string;
  items: { tex: string; display: boolean }[];
}

const FENCE_OPEN = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const RAW_HTML_OPEN = /^ {0,3}<(pre|script|style|textarea)(?:\s|>|$)/i;
const COMMENT_OPEN = /^ {0,3}<!--/;
const MAX_TEX = 4000;

function randomToken(): string {
  const bytes = new Uint8Array(6);
  globalThis.crypto.getRandomValues(bytes);
  return `CCMATH${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}Q`;
}

/** Inline formulas in one line of prose, skipping `code` spans and escaped dollars. */
function inlineMath(line: string, add: (tex: string, display: boolean) => string): string {
  let out = "";
  let i = 0;
  while (i < line.length) {
    const ch = line[i];
    if (ch === "\\" && (line[i + 1] === "(" || line[i + 1] === "[")) {
      const closer = line[i + 1] === "(" ? "\\)" : "\\]";
      const end = line.indexOf(closer, i + 2);
      if (end !== -1 && line.slice(i + 2, end).trim() !== "") {
        out += add(line.slice(i + 2, end), line[i + 1] === "[");
        i = end + 2;
        continue;
      }
    }
    if (ch === "\\" && i + 1 < line.length) {
      out += line.slice(i, i + 2);
      i += 2;
      continue;
    }
    if (ch === "`") {
      const run = line.slice(i).match(/^`+/)![0];
      const end = line.indexOf(run, i + run.length);
      if (end === -1) {
        out += run;
        i += run.length;
        continue;
      }
      out += line.slice(i, end + run.length);
      i = end + run.length;
      continue;
    }
    if (ch === "$") {
      const display = line[i + 1] === "$";
      const open = display ? 2 : 1;
      const start = i + open;
      const close = findClose(line, start, display);
      if (close !== -1) {
        out += add(line.slice(start, close), display);
        i = close + open;
        continue;
      }
      out += line.slice(i, i + open);
      i += open;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

function findClose(line: string, start: number, display: boolean): number {
  const first = line[start];
  if (first === undefined || /\s/.test(first) || (!display && first === "$")) return -1;
  for (let j = start + 1; j < line.length; j++) {
    if (line[j] === "\\") {
      j++;
      continue;
    }
    if (line[j] !== "$") continue;
    if (display) {
      if (line[j + 1] === "$") return j;
      continue;
    }
    if (/\s/.test(line[j - 1]) || /\d/.test(line[j + 1] ?? "")) continue;
    return j;
  }
  return -1;
}

export function extractMath(markdown: string): { markdown: string; math: MathSet } {
  const lines = markdown.split(/\r?\n/);
  const math: MathSet = { token: randomToken(), items: [] };
  const add = (tex: string, display: boolean) => {
    math.items.push({ tex: tex.trim(), display });
    return `${math.token}${math.items.length - 1}Z`;
  };
  let fence: { char: string; len: number } | null = null;
  let rawEnd: RegExp | null = null;
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (fence) {
      const close = line.match(/^ {0,3}(`{3,}|~{3,})\s*$/);
      if (close && close[1][0] === fence.char && close[1].length >= fence.len) fence = null;
      out.push(line);
      continue;
    }
    if (rawEnd) {
      if (rawEnd.test(line)) rawEnd = null;
      out.push(line);
      continue;
    }
    const open = line.match(FENCE_OPEN);
    if (open && !(open[1][0] === "`" && open[2].includes("`"))) {
      fence = { char: open[1][0], len: open[1].length };
      out.push(line);
      continue;
    }
    const raw = line.match(RAW_HTML_OPEN);
    if (raw) {
      const end = new RegExp(`</${raw[1]}>`, "i");
      if (!end.test(line)) rawEnd = end;
      out.push(line);
      continue;
    }
    if (COMMENT_OPEN.test(line)) {
      if (!/-->/.test(line)) rawEnd = /-->/;
      out.push(line);
      continue;
    }
    // Indented code (4+ spaces or a tab after a blank line) is left alone.
    const prevBlank = i === 0 || lines[i - 1].trim() === "";
    if (prevBlank && /^( {4}|\t)/.test(line)) {
      out.push(line);
      continue;
    }
    // A display block: a line that is only `$$` (or `\[`), the formula, and a closing `$$` (or `\]`) line.
    if (line.trim() === "$$" || line.trim() === "\\[") {
      const closer = line.trim() === "$$" ? "$$" : "\\]";
      const end = lines.findIndex((l, k) => k > i && l.trim() === closer);
      if (end !== -1) {
        out.push(add(lines.slice(i + 1, end).join("\n"), true));
        i = end;
        continue;
      }
    }
    out.push(inlineMath(line, add));
  }
  return { markdown: out.join("\n"), math };
}

export function renderTex(tex: string, display: boolean): string {
  if (tex.length > MAX_TEX) return `<code class="cc-math-error">${escapeHtml(tex.slice(0, 200))}…</code>`;
  return katex.renderToString(tex, {
    displayMode: display,
    throwOnError: false, // a mistake shows in red where it is, the rest of the post still renders
    strict: "ignore",
    trust: false, // no \href, \url, \includegraphics or \htmlClass from author text
    maxExpand: 500,
    maxSize: 20,
  });
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/**
 * Swap this render's tokens for KaTeX HTML. Must run AFTER sanitizing, and its output must not be
 * sanitized again. A display formula that is a whole paragraph becomes a centred block.
 */
export function injectMath(html: string, math: MathSet): string {
  if (math.items.length === 0) return html;
  const item = (n: string) => math.items[Number(n)];
  const block = new RegExp(`<p>\\s*${math.token}(\\d{1,5})Z\\s*</p>`, "g");
  const inline = new RegExp(`${math.token}(\\d{1,5})Z`, "g");
  return html
    .replace(block, (m, n: string) => {
      const it = item(n);
      if (!it) return m;
      return it.display ? `<div class="cc-math cc-math-display">${renderTex(it.tex, true)}</div>` : `<p>${renderTex(it.tex, false)}</p>`;
    })
    .replace(inline, (m, n: string) => {
      const it = item(n);
      if (!it) return m;
      return `<span class="cc-math${it.display ? " cc-math-display" : ""}">${renderTex(it.tex, it.display)}</span>`;
    });
}
