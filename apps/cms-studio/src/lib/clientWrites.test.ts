import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

// Lint (EGM review 2026-11-28): the API proxy refuses cookie writes that aren't JSON (CSRF guard). Sign-out
// was silently broken by that, so every Studio write call must declare JSON (sign-out is exempt in proxy.ts).
const SRC = path.resolve(__dirname, "..");
const files = (fs.readdirSync(SRC, { recursive: true }) as string[])
  .map((f) => String(f))
  .filter((f) => /\.(ts|tsx)$/.test(f) && !/test|__integration__|[\/]api[\/]/.test(f));

describe("client write calls", () => {
  it("every non-GET fetch to /api sends a JSON content type", () => {
    const offenders: string[] = [];
    for (const f of files) {
      const text = fs.readFileSync(path.join(SRC, f), "utf8");
      for (const m of text.matchAll(/fetch\(\s*[`"']\/api\/([^`"']+)[`"']\s*,\s*\{/g)) {
        const window = text.slice(m.index!, m.index! + 600);
        const method = /method:\s*["'](POST|PATCH|PUT|DELETE)["']/.exec(window.slice(0, window.indexOf("})") + 2 || 600));
        if (!method || m[1].startsWith("auth/logout")) continue;
        if (!/application\/json/.test(window)) offenders.push(`${f}: ${method[1]} /api/${m[1]}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
