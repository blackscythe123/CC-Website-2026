"use client";

import { useMemo, useRef, useState } from "react";
import { ClipboardPaste, Plus, Trash2 } from "lucide-react";
import { rankEntries, validateJsonSection, type Leaderboard } from "@coding-club/content-schema/sections";
import { Badge, Button, Card, Field, IconButton, Input, Select, Textarea } from "@/components/ui";
import { fingerprint } from "@/lib/hooks/useStudioState";
import { slugify } from "./sectionForms";
import { useReportDirty } from "./useReportDirty";

interface EntryDraft {
  id: string;
  name: string;
  scoreText: string;
  github: string;
  note: string;
}
export interface BoardDraft {
  id: string;
  title: string;
  period: string;
  unit: string;
  status: "active" | "archived";
  entries: EntryDraft[];
  csv: string;
  csvOpen: boolean;
  csvMessage: string | null;
}

const emptyBoard = (): BoardDraft => ({ id: "", title: "", period: "", unit: "points", status: "active", entries: [], csv: "", csvOpen: false, csvMessage: null });
const emptyEntry = (): EntryDraft => ({ id: "", name: "", scoreText: "0", github: "", note: "" });

export function fromData(data: Leaderboard | null): BoardDraft[] {
  return (data?.boards ?? []).map((b) => ({
    id: b.id,
    title: b.title,
    period: b.period,
    unit: b.unit,
    status: b.status,
    csv: "",
    csvOpen: false,
    csvMessage: null,
    entries: b.entries.map((e) => ({ id: e.id, name: e.name, scoreText: String(e.score), github: e.github ?? "", note: e.note ?? "" })),
  }));
}

function uniqueId(base: string, taken: Set<string>): string {
  const root = base || "item";
  let id = root.slice(0, 40);
  let n = 2;
  while (taken.has(id)) id = `${root.slice(0, 36)}-${n++}`;
  taken.add(id);
  return id;
}

/** Drafts to the JSON the schema expects. Ids are kept for existing rows and made from the name for new ones. */
export function toLeaderboard(boards: BoardDraft[]): unknown {
  const boardIds = new Set<string>();
  return {
    version: 1,
    boards: boards.map((b) => {
      const entryIds = new Set<string>();
      return {
        id: uniqueId(b.id || slugify(b.title, 40), boardIds),
        title: b.title.trim(),
        period: b.period.trim(),
        unit: b.unit.trim(),
        status: b.status,
        entries: b.entries.map((e) => ({
          id: uniqueId(e.id || slugify(e.name, 40), entryIds),
          name: e.name.trim(),
          score: e.scoreText.trim() === "" ? Number.NaN : Number(e.scoreText),
          ...(e.github.trim() ? { github: e.github.trim() } : {}),
          ...(e.note.trim() ? { note: e.note.trim() } : {}),
        })),
      };
    }),
  };
}

/** The comparable content of a set of boards (ignores the open/closed state of the CSV box). */
export function boardsSnapshot(boards: BoardDraft[]): string {
  return fingerprint(toLeaderboard(boards));
}

/** The boards without board number `i` (the caller keeps the old list so the removal can be undone). */
export function withoutBoard(boards: BoardDraft[], i: number): BoardDraft[] {
  return boards.filter((_, j) => j !== i);
}

/** Replace a board's rows with what was pasted. Returns null when nothing usable was found. */
export function withCsvRows(board: BoardDraft): { board: BoardDraft } | null {
  const { entries, skipped } = parseCsv(board.csv);
  if (!entries.length) return null;
  return {
    board: {
      ...board,
      entries,
      csv: "",
      csvOpen: false,
      csvMessage: `Filled ${entries.length} row${entries.length === 1 ? "" : "s"}${skipped ? `; skipped ${skipped} line${skipped === 1 ? "" : "s"} that didn't have a name and a number score` : ""}.`,
    },
  };
}

/** Split one CSV line, with simple "quoted, values" support. */
function splitCsv(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") {
      out.push(cur.trim());
      cur = "";
    } else cur += c;
  }
  out.push(cur.trim());
  return out;
}

export function parseCsv(text: string): { entries: EntryDraft[]; skipped: number } {
  const entries: EntryDraft[] = [];
  let skipped = 0;
  text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .forEach((line, i) => {
      const [name = "", score = "", github = "", note = ""] = splitCsv(line);
      const isNum = score !== "" && Number.isFinite(Number(score));
      if (!name || !isNum) {
        if (i !== 0) skipped++; // a first line that isn't data is a header row
        return;
      }
      entries.push({ id: "", name, scoreText: score, github, note });
    });
  return { entries, skipped };
}

export default function LeaderboardEditor({
  initial,
  submitting,
  onSubmit,
  onCancel,
  onDirtyChange,
}: {
  initial: Leaderboard | null;
  submitting: boolean;
  onSubmit: (data: unknown) => void;
  onCancel: () => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const [boards, setBoards] = useState<BoardDraft[]>(() => fromData(initial));
  const [showErrors, setShowErrors] = useState(false);
  // The last change that replaced or removed data, so it can be taken back.
  const [undo, setUndo] = useState<{ label: string; before: BoardDraft[] } | null>(null);
  const baseline = useRef<string | null>(null);
  if (baseline.current === null) baseline.current = boardsSnapshot(boards);
  const dirty = boardsSnapshot(boards) !== baseline.current;
  useReportDirty(dirty, onDirtyChange);

  const result = useMemo(() => {
    const data = toLeaderboard(boards);
    const bad = boards.some((b) => b.entries.some((e) => e.scoreText.trim() === "" || !Number.isFinite(Number(e.scoreText))));
    const r = validateJsonSection("leaderboard", data);
    const errors = [...(bad ? ["Every score must be a number."] : []), ...r.errors.filter((e) => !(bad && /score/.test(e)))];
    return { data, errors };
  }, [boards]);

  const update = (bi: number, patch: Partial<BoardDraft>) => setBoards((bs) => bs.map((b, i) => (i === bi ? { ...b, ...patch } : b)));
  const updateEntry = (bi: number, ei: number, patch: Partial<EntryDraft>) =>
    setBoards((bs) => bs.map((b, i) => (i === bi ? { ...b, entries: b.entries.map((e, j) => (j === ei ? { ...e, ...patch } : e)) } : b)));

  const fillFromCsv = (bi: number) => {
    const filled = withCsvRows(boards[bi]);
    if (!filled) return update(bi, { csvMessage: "Couldn't find any rows. Use one row per line: name,score,github,note (github and note are optional)." });
    if (boards[bi].entries.length) setUndo({ label: "Pasted rows replaced the old ones.", before: boards });
    setBoards((bs) => bs.map((b, i) => (i === bi ? filled.board : b)));
  };

  return (
    <div className="space-y-4">
      {boards.length === 0 ? <p className="text-sm text-muted">No boards yet. Add one to start a leaderboard.</p> : null}
      {boards.map((b, bi) => {
        const rankOf = new Map<number, number>();
        rankEntries(b.entries.map((e, i) => ({ i, name: e.name, score: Number(e.scoreText) || 0 }))).forEach((r) => rankOf.set(r.i, r.rank));
        return (
          <Card key={bi} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Board title" htmlFor={`lb-${bi}-title`}>
                <Input id={`lb-${bi}-title`} value={b.title} maxLength={80} onChange={(e) => update(bi, { title: e.target.value })} />
              </Field>
              <Field label="Period" htmlFor={`lb-${bi}-period`} hint="For example “Fall 2026” or “All time”.">
                <Input id={`lb-${bi}-period`} value={b.period} maxLength={40} onChange={(e) => update(bi, { period: e.target.value })} />
              </Field>
              <Field label="What the score counts" htmlFor={`lb-${bi}-unit`} hint="For example points, solves, stars.">
                <Input id={`lb-${bi}-unit`} value={b.unit} maxLength={20} onChange={(e) => update(bi, { unit: e.target.value })} />
              </Field>
              <Field label="Status" htmlFor={`lb-${bi}-status`}>
                <Select id={`lb-${bi}-status`} value={b.status} onChange={(e) => update(bi, { status: e.target.value as "active" | "archived" })}>
                  <option value="active">Active</option>
                  <option value="archived">Archived</option>
                </Select>
              </Field>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-[13px] font-bold uppercase tracking-wide text-muted">Entries ({b.entries.length})</h4>
                <Button size="sm" icon={ClipboardPaste} onClick={() => update(bi, { csvOpen: !b.csvOpen, csvMessage: null })}>
                  Paste CSV
                </Button>
              </div>
              {b.csvOpen ? (
                <div className="space-y-2 rounded-lg border border-border bg-surface-2 p-3">
                  <label htmlFor={`lb-${bi}-csv`} className="block text-[13px] font-semibold">
                    One row per line: name,score,github,note
                  </label>
                  <Textarea
                    id={`lb-${bi}-csv`}
                    rows={5}
                    placeholder={"Asha,120,asha-dev,Fastest solver\nRavi,95"}
                    value={b.csv}
                    onChange={(e) => update(bi, { csv: e.target.value })}
                  />
                  <p className="text-xs text-muted">This replaces the rows below. GitHub and note are optional.</p>
                  <Button size="sm" variant="primary" onClick={() => fillFromCsv(bi)}>
                    Fill the board
                  </Button>
                </div>
              ) : null}
              {b.csvMessage ? <p className="text-xs text-muted">{b.csvMessage}</p> : null}

              {b.entries.map((e, ei) => (
                <div key={ei} className="flex flex-wrap items-center gap-2">
                  <Badge tone="neutral" className="w-9 justify-center" title="Rank (ties share a rank)">
                    #{rankOf.get(ei)}
                  </Badge>
                  <Input aria-label={`Row ${ei + 1} name`} placeholder="Name" className="min-w-0 flex-1 basis-32" value={e.name} onChange={(ev) => updateEntry(bi, ei, { name: ev.target.value })} />
                  <Input
                    aria-label={`Row ${ei + 1} score`}
                    type="number"
                    inputMode="decimal"
                    placeholder="Score"
                    className="w-24"
                    value={e.scoreText}
                    onChange={(ev) => updateEntry(bi, ei, { scoreText: ev.target.value })}
                  />
                  <Input aria-label={`Row ${ei + 1} GitHub`} placeholder="GitHub (optional)" className="min-w-0 flex-1 basis-32" value={e.github} onChange={(ev) => updateEntry(bi, ei, { github: ev.target.value })} />
                  <Input aria-label={`Row ${ei + 1} note`} placeholder="Note (optional)" className="min-w-0 flex-1 basis-32" value={e.note} onChange={(ev) => updateEntry(bi, ei, { note: ev.target.value })} />
                  <IconButton
                    icon={Trash2}
                    tone="danger"
                    label={`Remove row ${ei + 1}`}
                    onClick={() => update(bi, { entries: b.entries.filter((_, j) => j !== ei) })}
                  />
                </div>
              ))}
              <div className="flex flex-wrap justify-between gap-2">
                <Button size="sm" icon={Plus} onClick={() => update(bi, { entries: [...b.entries, emptyEntry()] })}>
                  Add a row
                </Button>
                <Button size="sm" variant="ghost" icon={Trash2} onClick={() => {
                    setUndo({ label: `Removed the board “${b.title.trim() || "Untitled"}”.`, before: boards });
                    setBoards((bs) => withoutBoard(bs, bi));
                  }}>
                  Remove this board
                </Button>
              </div>
            </div>
          </Card>
        );
      })}
      {boards.length < 12 ? (
        <Button icon={Plus} onClick={() => setBoards((bs) => [...bs, emptyBoard()])}>
          Add a board
        </Button>
      ) : null}

      {undo ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm" role="status">
          <span className="min-w-0 flex-1">{undo.label}</span>
          <Button
            size="sm"
            onClick={() => {
              setBoards(undo.before);
              setUndo(null);
            }}
          >
            Undo
          </Button>
        </div>
      ) : null}
      {showErrors && result.errors.length ? (
        <ul className="list-disc space-y-0.5 rounded-lg bg-danger-bg p-3 pl-7 text-sm text-danger" role="alert">
          {result.errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        <Button onClick={onCancel} disabled={submitting}>
          Cancel
        </Button>
        {dirty ? <span className="self-center text-[13px] font-semibold text-warning">Unsaved changes</span> : null}
        <Button
          variant="primary"
          loading={submitting}
          disabled={!dirty}
          onClick={() => {
            setShowErrors(true);
            if (!result.errors.length) onSubmit(result.data);
          }}
        >
          Save as a request
        </Button>
      </div>
    </div>
  );
}
