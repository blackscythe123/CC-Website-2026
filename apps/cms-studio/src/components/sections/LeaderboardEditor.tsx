"use client";

import { useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, CalendarPlus, ClipboardPaste, Download, FileSpreadsheet, GripVertical, Plus, RefreshCw, Trash2 } from "lucide-react";
import { rankEntries, validateJsonSection, type Leaderboard } from "@coding-club/content-schema/sections";
import { Badge, Button, Card, Field, IconButton, Input, Select, Textarea } from "@/components/ui";
import { fingerprint } from "@/lib/hooks/useStudioState";
import { slugify } from "./sectionForms";
import { useReportDirty } from "./useReportDirty";
import {
  csvFileName,
  CSV_TEMPLATE,
  diffSummary,
  downloadText,
  entriesToCsv,
  mergeChangesAnything,
  mergeScores,
  moveEntry,
  parseScoreLines,
  sortEntries,
  isHeaderRow,
  splitCsv,
  splitRecords,
  startNextPeriod,
  suggestNextPeriod,
  uniqueId,
  MAX_BOARDS,
} from "./leaderboardTools";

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

export function parseCsv(text: string): { entries: EntryDraft[]; skipped: number } {
  const entries: EntryDraft[] = [];
  let skipped = 0;
  splitRecords(text).forEach((rec, i) => {
    const cells = splitCsv(rec.text.trim());
    const [name = "", score = "", github = "", note = ""] = cells;
    const isNum = score !== "" && Number.isFinite(Number(score));
    if (!name || !isNum) {
      if (i !== 0 || !isHeaderRow(cells)) skipped++; // a first line of column titles is a header row
      return;
    }
    entries.push({ id: "", name, scoreText: score, github, note });
  });
  return { entries, skipped };
}

/** A number box that moves a row to that position when you press Enter or leave the box. */
function PositionInput({ index, count, label, onMove }: { index: number; count: number; label: string; onMove: (to: number) => void }) {
  const [text, setText] = useState<string | null>(null);
  const commit = () => {
    const n = Math.round(Number(text));
    setText(null);
    if (Number.isFinite(n) && n >= 1) onMove(Math.min(count, n) - 1);
  };
  return (
    <Input
      aria-label={label}
      type="number"
      inputMode="numeric"
      min={1}
      max={count}
      className="w-16"
      value={text ?? String(index + 1)}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => text !== null && commit()}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          commit();
        }
      }}
    />
  );
}

/** Update-by-name, download, sort and next-period tools for one board. */
function BoardTools({
  board,
  index,
  canAddBoard,
  onEntries,
  onNextPeriod,
}: {
  board: BoardDraft;
  index: number;
  canAddBoard: boolean;
  onEntries: (entries: EntryDraft[], undoLabel: string | null) => void;
  onNextPeriod: (opts: { title: string; period: string; keepScores: boolean }) => void;
}) {
  const [panel, setPanel] = useState<"none" | "merge" | "next">("none");
  const [text, setText] = useState("");
  const [nextTitle, setNextTitle] = useState(board.title);
  const [nextPeriod, setNextPeriod] = useState(() => suggestNextPeriod(board.period));
  const [keepScores, setKeepScores] = useState(false);
  const parsed = useMemo(() => parseScoreLines(text), [text]);
  const merged = useMemo(() => mergeScores(board.entries, parsed.rows), [board.entries, parsed.rows]);
  const id = `lb-${index}`;
  const toggle = (p: "merge" | "next") => setPanel((cur) => (cur === p ? "none" : p));
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" icon={RefreshCw} aria-pressed={panel === "merge"} onClick={() => toggle("merge")}>
          Update scores by name
        </Button>
        <Button size="sm" icon={Download} disabled={!board.entries.length} onClick={() => downloadText(csvFileName(board.title), entriesToCsv(board.entries))}>
          Download CSV
        </Button>
        <Button size="sm" icon={FileSpreadsheet} onClick={() => downloadText("leaderboard-template.csv", CSV_TEMPLATE)}>
          Download template
        </Button>
        <Button size="sm" variant="ghost" disabled={board.entries.length < 2} onClick={() => onEntries(sortEntries(board.entries, "score"), "Rows sorted by score.")}>
          Sort by score
        </Button>
        <Button size="sm" variant="ghost" disabled={board.entries.length < 2} onClick={() => onEntries(sortEntries(board.entries, "name"), "Rows sorted by name.")}>
          Sort by name
        </Button>
        <Button size="sm" variant="ghost" icon={CalendarPlus} disabled={!canAddBoard} title={canAddBoard ? undefined : "A leaderboard can have up to 12 boards."} aria-pressed={panel === "next"} onClick={() => toggle("next")}>
          Start next period
        </Button>
      </div>

      {panel === "merge" ? (
        <div className="space-y-2 rounded-lg border border-border bg-surface-2 p-3">
          <label htmlFor={`${id}-merge`} className="block text-[13px] font-semibold">
            One row per line: name,score,github,note
          </label>
          <Textarea id={`${id}-merge`} rows={5} placeholder={"Asha,140\nNew Person,20,newperson"} value={text} onChange={(e) => setText(e.target.value)} />
          <p className="text-xs text-muted">
            People are matched by GitHub name first, then by name. Matches get the new score, new people are added and everyone else stays as they are. To replace every row instead, use Replace all rows.
          </p>
          {text.trim() ? (
            <div className="space-y-1 text-[13px]" aria-live="polite">
              <p className="font-semibold">{diffSummary(merged.diff)}</p>
              {merged.diff.updated.length ? (
                <ul className="list-disc pl-5">
                  {merged.diff.updated.map((u) => (
                    <li key={u.name}>
                      {u.name}: {u.from} to {u.to}
                    </li>
                  ))}
                </ul>
              ) : null}
              {merged.diff.added.length ? <p>Added: {merged.diff.added.map((a) => `${a.name} (${a.score})`).join(", ")}</p> : null}
              {merged.diff.unchanged.length ? <p className="text-muted">Same score already: {merged.diff.unchanged.join(", ")}</p> : null}
              {merged.diff.untouched ? <p className="text-muted">{merged.diff.untouched} other row{merged.diff.untouched === 1 ? "" : "s"} stay as they are.</p> : null}
              {merged.diff.overflow ? <p className="text-danger">{merged.diff.overflow} new row{merged.diff.overflow === 1 ? "" : "s"} can not be added: a board holds up to 200 rows.</p> : null}
              {parsed.bad.length ? (
                <div className="text-danger">
                  <p className="font-semibold">Skipped {parsed.bad.length} line{parsed.bad.length === 1 ? "" : "s"}:</p>
                  <ul className="list-disc pl-5">
                    {parsed.bad.map((b) => (
                      <li key={b.line}>
                        Line {b.line} ({b.text}): {b.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}
          <Button
            size="sm"
            variant="primary"
            disabled={!mergeChangesAnything(merged.diff)}
            onClick={() => {
              onEntries(merged.entries, "Scores were updated.");
              setText("");
              setPanel("none");
            }}
          >
            Apply these changes
          </Button>
        </div>
      ) : null}

      {panel === "next" ? (
        <div className="space-y-2 rounded-lg border border-border bg-surface-2 p-3">
          <p className="text-[13px] text-muted">Makes a copy of this board for the new period and archives this one. You can undo it right after.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="New board title" htmlFor={`${id}-next-title`}>
              <Input id={`${id}-next-title`} value={nextTitle} maxLength={80} onChange={(e) => setNextTitle(e.target.value)} />
            </Field>
            <Field label="New period" htmlFor={`${id}-next-period`}>
              <Input id={`${id}-next-period`} value={nextPeriod} maxLength={40} onChange={(e) => setNextPeriod(e.target.value)} />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="h-4 w-4" checked={keepScores} onChange={(e) => setKeepScores(e.target.checked)} />
            Keep the current scores (otherwise every score starts at 0)
          </label>
          <Button
            size="sm"
            variant="primary"
            disabled={!nextTitle.trim() || !nextPeriod.trim()}
            onClick={() => {
              onNextPeriod({ title: nextTitle, period: nextPeriod, keepScores });
              setPanel("none");
            }}
          >
            Start the new period
          </Button>
        </div>
      ) : null}
    </div>
  );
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
  const [drag, setDrag] = useState<{ bi: number; ei: number } | null>(null);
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
                  Replace all rows
                </Button>
              </div>
              <BoardTools
                board={b}
                index={bi}
                canAddBoard={boards.length < MAX_BOARDS}
                onEntries={(entries, label) => {
                  if (label) setUndo({ label, before: boards });
                  update(bi, { entries });
                }}
                onNextPeriod={(opts) => {
                  const next = startNextPeriod(boards, bi, opts);
                  if (!next) return;
                  setUndo({ label: `Started “${opts.title.trim()}”. The old board is archived.`, before: boards });
                  setBoards(next);
                }}
              />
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
                  <p className="text-xs text-muted">This replaces every row below. To keep rows and only change scores, use Update scores by name. GitHub and note are optional.</p>
                  <Button size="sm" variant="primary" onClick={() => fillFromCsv(bi)}>
                    Fill the board
                  </Button>
                </div>
              ) : null}
              {b.csvMessage ? <p className="text-xs text-muted">{b.csvMessage}</p> : null}

              {b.entries.map((e, ei) => (
                <div
                  key={ei}
                  className={`flex flex-wrap items-center gap-2 ${drag && drag.bi === bi && drag.ei === ei ? "opacity-50" : ""}`}
                  onDragOver={(ev) => drag && drag.bi === bi && ev.preventDefault()}
                  onDrop={(ev) => {
                    ev.preventDefault();
                    if (drag && drag.bi === bi && drag.ei !== ei) update(bi, { entries: moveEntry(b.entries, drag.ei, ei) });
                    setDrag(null);
                  }}
                >
                  <span
                    draggable
                    role="img"
                    aria-label={`Drag row ${ei + 1} to move it`}
                    title="Drag to move"
                    className="cursor-grab text-muted"
                    onDragStart={(ev) => {
                      ev.dataTransfer.effectAllowed = "move";
                      ev.dataTransfer.setData("text/plain", String(ei));
                      setDrag({ bi, ei });
                    }}
                    onDragEnd={() => setDrag(null)}
                  >
                    <GripVertical className="h-4 w-4" aria-hidden />
                  </span>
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
                  <PositionInput index={ei} count={b.entries.length} label={`Row ${ei + 1} position`} onMove={(to) => update(bi, { entries: moveEntry(b.entries, ei, to) })} />
                  <IconButton icon={ArrowUp} size="sm" label={`Move row ${ei + 1} up`} disabled={ei === 0} onClick={() => update(bi, { entries: moveEntry(b.entries, ei, ei - 1) })} />
                  <IconButton icon={ArrowDown} size="sm" label={`Move row ${ei + 1} down`} disabled={ei === b.entries.length - 1} onClick={() => update(bi, { entries: moveEntry(b.entries, ei, ei + 1) })} />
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
