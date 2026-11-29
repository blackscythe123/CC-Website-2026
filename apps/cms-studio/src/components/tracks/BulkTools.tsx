"use client";

import { useMemo, useState } from "react";
import { Download, FileSpreadsheet, ListPlus, Upload } from "lucide-react";
import { Button, Field, Select, Textarea } from "@/components/ui";
import { downloadText } from "@/components/sections/leaderboardTools";
import type { EditTrack } from "@/lib/trackEditor";
import {
  allItems,
  appendItems,
  csvImportSummary,
  importTrackCsv,
  linksSummary,
  listSections,
  parseResourceLines,
  trackCsvName,
  trackToCsv,
  TRACK_CSV_TEMPLATE,
  type BadLine,
} from "./trackTools";

/** A number box that moves a resource to that place when you press Enter or leave the box (1 is first). */
export function PositionBox({ index, count, label, onMove }: { index: number; count: number; label: string; onMove: (to: number) => void }) {
  const [text, setText] = useState<string | null>(null);
  const commit = () => {
    const n = Math.round(Number(text));
    setText(null);
    if (Number.isFinite(n) && n >= 1) onMove(Math.min(count, n) - 1);
  };
  return (
    <>
      <label className="sr-only" htmlFor={label}>
        {label}
      </label>
      <input
        id={label}
        type="number"
        inputMode="numeric"
        min={1}
        max={count}
        title="Place in this list"
        className="h-7 w-14 rounded-md border border-border bg-bg px-1.5 text-[12px] text-muted"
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
    </>
  );
}

function BadLines({ lines }: { lines: BadLine[] }) {
  if (!lines.length) return null;
  return (
    <div className="text-[13px] text-danger">
      <p className="font-semibold">
        {lines.length} line{lines.length === 1 ? "" : "s"} can&apos;t be used:
      </p>
      <ul className="list-disc pl-5">
        {lines.slice(0, 20).map((b) => (
          <li key={b.line}>
            Line {b.line} ({b.text}): {b.reason}
          </li>
        ))}
        {lines.length > 20 ? <li>and {lines.length - 20} more</li> : null}
      </ul>
    </div>
  );
}

/** Paste many links at once, and move resources in and out of the track as CSV. */
export default function BulkTools({ edit, onChange }: { edit: EditTrack; onChange: (next: EditTrack) => void }) {
  const [panel, setPanel] = useState<"none" | "links" | "csv">("none");
  const sections = useMemo(() => listSections(edit), [edit]);
  const [target, setTarget] = useState("");
  const [links, setLinks] = useState("");
  const [csv, setCsv] = useState("");
  const [csvDone, setCsvDone] = useState<{ summary: string; bad: BadLine[] } | null>(null);
  const targetKey = sections.some((s) => s.key === target) ? target : sections[0]?.key ?? "";
  const existing = useMemo(() => allItems(edit).map((x) => x.item.url), [edit]);
  const parsed = useMemo(() => parseResourceLines(links, existing), [links, existing]);
  const csvPreview = useMemo(() => (csv.trim() ? importTrackCsv(edit, csv) : null), [edit, csv]);
  const toggle = (p: "links" | "csv") => setPanel((c) => (c === p ? "none" : p));

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" icon={ListPlus} aria-pressed={panel === "links"} onClick={() => toggle("links")}>
          Paste links
        </Button>
        <Button size="sm" icon={FileSpreadsheet} aria-pressed={panel === "csv"} onClick={() => toggle("csv")}>
          CSV import and export
        </Button>
      </div>

      {panel === "links" ? (
        <div className="space-y-2 rounded-lg border border-border bg-surface-2 p-3">
          <Field label="Add them to" htmlFor="bulk-links-target" className="max-w-sm">
            <Select id="bulk-links-target" value={targetKey} onChange={(e) => setTarget(e.target.value)}>
              {sections.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </Select>
          </Field>
          <label htmlFor="bulk-links" className="block text-[13px] font-semibold">
            One resource per line: Title | link, or Title - link, or just the link
          </label>
          <Textarea id="bulk-links" rows={6} value={links} onChange={(e) => setLinks(e.target.value)} placeholder={"Two Sum | https://leetcode.com/problems/two-sum/\nhttps://www.youtube.com/watch?v=dQw4w9WgXcQ"} />
          <p className="text-xs text-muted" aria-live="polite">
            {linksSummary(parsed)} YouTube video and playlist links become videos.
          </p>
          <BadLines lines={parsed.bad} />
          <Button
            size="sm"
            variant="primary"
            disabled={!parsed.items.length || !targetKey}
            onClick={() => {
              onChange(appendItems(edit, targetKey, parsed.items));
              setLinks("");
              setPanel("none");
            }}
          >
            Add {parsed.items.length || ""} resource{parsed.items.length === 1 ? "" : "s"}
          </Button>
        </div>
      ) : null}

      {panel === "csv" ? (
        <div className="space-y-2 rounded-lg border border-border bg-surface-2 p-3">
          <div className="flex flex-wrap gap-2">
            <Button size="sm" icon={Download} disabled={!allItems(edit).length} onClick={() => downloadText(trackCsvName(edit.title), trackToCsv(edit))}>
              Download this track as CSV
            </Button>
            <Button size="sm" icon={FileSpreadsheet} onClick={() => downloadText("track-template.csv", TRACK_CSV_TEMPLATE)}>
              Download template
            </Button>
          </div>
          <label htmlFor="bulk-csv" className="block text-[13px] font-semibold">
            Paste CSV rows: topic, subtopic, type, title, url, difficulty, description
          </label>
          <Textarea id="bulk-csv" rows={6} value={csv} onChange={(e) => setCsv(e.target.value)} />
          <p className="text-xs text-muted" aria-live="polite">
            Importing only adds resources. Topics and subtopics are matched by title, and created when they are new. Nothing existing is changed or removed.
            {csvPreview ? ` ${csvImportSummary(csvPreview)}` : ""}
          </p>
          <BadLines lines={csvPreview?.bad ?? []} />
          {csvDone ? <p className="text-[13px] text-muted">{csvDone.summary}</p> : null}
          <Button
            size="sm"
            variant="primary"
            icon={Upload}
            disabled={!csvPreview || csvPreview.added === 0}
            onClick={() => {
              if (!csvPreview) return;
              onChange(csvPreview.edit);
              setCsvDone({ summary: csvImportSummary(csvPreview), bad: csvPreview.bad });
              setCsv("");
            }}
          >
            Import the rows
          </Button>
        </div>
      ) : null}
    </div>
  );
}

