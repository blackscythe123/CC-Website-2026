"use client";

import { useState } from "react";
import { Landmark, X } from "lucide-react";
import { Badge, Button, Card, PersonName } from "@/components/ui";
import AddByUsername from "@/components/people/AddByUsername";
import { useToast } from "@/components/toast/ToastProvider";
import { readApiJson } from "@/lib/hooks/apiClient";
import { useConfirmed, useUnsavedGuard } from "@/lib/hooks/useStudioState";
import { nextDraft, prHeadsChanged, stageLogin } from "@/components/sections/sectionsState";

/**
 * Office Bearers (Superadmin only): they edit every club section except People and switch club sections on or off.
 * Appointed here only, never taken from the People page. Same staged pattern as PR Heads: Add and the cross change
 * the list on screen, "Save Office Bearers" stores the whole list in one commit, Undo goes back to what is stored.
 */
export default function OfficeBearersCard({ officeBearers, onSaved }: { officeBearers: string[]; onSaved?: (list: string[]) => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [saved, setConfirmed] = useConfirmed(officeBearers, "office-bearers", (a, b) => !prHeadsChanged(a, b));
  const savedKey = JSON.stringify(saved);
  const [draft, setDraft] = useState<string[]>(saved);
  const [seen, setSeen] = useState({ key: savedKey, saved });
  if (savedKey !== seen.key) {
    setSeen({ key: savedKey, saved });
    const next = nextDraft({ draft: { list: draft }, previousSaved: { list: seen.saved }, saved: { list: saved }, sameVertical: true });
    setDraft(next.list ?? []);
  }
  const dirty = prHeadsChanged(saved, draft);
  useUnsavedGuard(dirty);

  const stage = (login: string) => {
    const r = stageLogin(draft, login);
    if (r.problem) return toast.info(r.problem);
    setDraft(r.list);
  };

  const save = async () => {
    setBusy(true);
    try {
      const { ok, data } = await readApiJson(
        await fetch("/api/sections/editors", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "set", officeBearers: draft }) })
      );
      if (!ok) throw new Error(data.error || "Could not save Office Bearers");
      const stored = Array.isArray(data.officeBearers) ? (data.officeBearers as string[]) : draft;
      setConfirmed(stored);
      onSaved?.(stored);
      if (data.message === "No change.") toast.info("Nothing to save.");
      else toast.success("Office Bearers saved.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save Office Bearers");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="space-y-3">
      <div className="flex items-center gap-2">
        <Landmark className="h-4 w-4 text-warning" aria-hidden />
        <h3 className="text-[15px] font-bold">Office Bearers</h3>
        <span className="text-[13px] text-muted">· club sections</span>
      </div>
      <p className="text-sm text-muted">
        Office Bearers can edit every club section except People, and choose which club sections the main site shows. Add or remove people, then press Save Office Bearers.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {draft.length === 0 ? <span className="text-[13px] text-muted">No Office Bearers yet.</span> : null}
        {draft.map((h) => (
          <Badge key={h} tone="accent">
            <PersonName login={h} size={18} />
            <button
              type="button"
              aria-label={`Remove @${h} as Office Bearer`}
              className="ml-0.5 rounded-full hover:text-danger"
              disabled={busy}
              onClick={() => setDraft((d) => d.filter((x) => x !== h))}
            >
              <X className="h-3 w-3" aria-hidden />
            </button>
          </Badge>
        ))}
      </div>
      <AddByUsername
        id="office-bearer-add"
        busy={busy}
        problem={(login) => (draft.some((x) => x.toLowerCase() === login.toLowerCase()) ? `@${login} is already in the list.` : null)}
        onAdd={stage}
      />
      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-3">
        {dirty ? <span className="text-[13px] font-semibold text-warning">Unsaved changes</span> : null}
        {dirty ? (
          <Button variant="secondary" size="sm" disabled={busy} onClick={() => setDraft(saved)}>
            Undo
          </Button>
        ) : null}
        <Button variant="primary" disabled={!dirty} loading={busy} onClick={() => void save()}>
          Save Office Bearers
        </Button>
      </div>
    </Card>
  );
}
