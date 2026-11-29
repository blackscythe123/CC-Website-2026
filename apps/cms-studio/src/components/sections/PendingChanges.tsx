"use client";

import { Send, Undo2 } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui";
import { changeLabel, saveLabel, stageKey, traySummary, type Tray } from "./tray";

/**
 * The "Pending changes" tray: adds, edits and removals wait here until one button saves them all as one request.
 * Nothing in the tray is on the website, or even saved as a request, yet.
 */
export default function PendingChanges({
  tray,
  noun,
  teamLabel,
  saving,
  disabled,
  onUndo,
  onSave,
  stale = {},
}: {
  tray: Tray;
  noun: string;
  teamLabel?: (team: string) => string;
  saving: boolean;
  disabled: boolean;
  onUndo: (key: string) => void;
  onSave: () => void;
  /** Staged changes (by key) that are out of date against the live site, with why; saving waits until they are reviewed or undone. */
  stale?: Record<string, string>;
}) {
  const staleCount = Object.keys(stale).length;
  return (
    <Card className="space-y-3" aria-label="Pending changes">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="min-w-0 flex-1 text-[15px] font-bold">Pending changes</h3>
        {tray.length ? <span className="text-[13px] text-muted">{traySummary(tray)}</span> : null}
      </div>
      {tray.length === 0 ? (
        <p className="text-sm text-muted">Add, edit or remove items below. They wait here, so you can save them all as one request.</p>
      ) : (
        <ul className="divide-y divide-border">
          {tray.map((c) => (
            <li key={stageKey(c.team, c.slug)} className="flex flex-wrap items-center gap-2 py-2">
              <Badge tone={c.op === "remove" ? "danger" : c.op === "add" ? "success" : "accent"}>{c.op === "add" ? "New" : c.op === "edit" ? "Edited" : "Removed"}</Badge>
              <span className="min-w-0 flex-1 truncate text-sm">{changeLabel(c, noun, teamLabel)}</span>
              <Button size="sm" variant="ghost" icon={Undo2} disabled={disabled} onClick={() => onUndo(stageKey(c.team, c.slug))}>
                Undo
              </Button>
              {stale[stageKey(c.team, c.slug)] ? (
                <p role="alert" className="w-full text-[13px] font-semibold text-danger">
                  {stale[stageKey(c.team, c.slug)]}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {staleCount ? (
          <span className="text-[13px] font-semibold text-danger">
            {staleCount === 1 ? "1 change is out of date" : `${staleCount} changes are out of date`}: review or undo it to save
          </span>
        ) : tray.length ? (
          <span className="text-[13px] font-semibold text-warning">Not saved as a request yet</span>
        ) : null}
        <Button variant="primary" icon={Send} loading={saving} disabled={disabled || tray.length === 0 || staleCount > 0} onClick={onSave}>
          {saveLabel(tray.length)}
        </Button>
      </div>
    </Card>
  );
}
