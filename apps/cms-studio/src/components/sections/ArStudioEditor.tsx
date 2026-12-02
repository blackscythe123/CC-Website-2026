"use client";

import { useMemo, useRef, useState } from "react";
import {
  AR_DANCE_PRESETS,
  validateJsonSection,
  type ArDancePreset,
  type ArStudioConfig,
  type ArStudioMove,
} from "@coding-club/content-schema/sections";
import { Button, Card, Field, Input, Select, Textarea } from "@/components/ui";
import { fingerprint } from "@/lib/hooks/useStudioState";
import { useReportDirty } from "./useReportDirty";

const PRESET_DEFAULTS: Record<ArDancePreset, { label: string; tempo: string }> = {
  bounce: { label: "Groove Bounce", tempo: "108 BPM" },
  robot: { label: "Synth Robot", tempo: "120 BPM" },
  wave: { label: "Fluid Wave", tempo: "96 BPM" },
  spin: { label: "Turbo Spin", tempo: "128 BPM" },
};

const DEFAULT_MOVES: ArStudioMove[] = AR_DANCE_PRESETS.map((id) => ({
  id,
  label: PRESET_DEFAULTS[id].label,
  tempo: PRESET_DEFAULTS[id].tempo,
}));

export default function ArStudioEditor({
  initial,
  submitting,
  onSubmit,
  onCancel,
  onDirtyChange,
}: {
  initial: ArStudioConfig | null;
  submitting: boolean;
  onSubmit: (data: unknown) => void;
  onCancel: () => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const [headline, setHeadline] = useState(initial?.headline ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [defaultMove, setDefaultMove] = useState<ArDancePreset>(initial?.defaultMove ?? "bounce");
  const [allowCustomGlb, setAllowCustomGlb] = useState<boolean>(initial?.allowCustomGlb ?? true);
  const [moves, setMoves] = useState<ArStudioMove[]>(() =>
    initial?.moves?.length ? initial.moves.map((m) => ({ ...m })) : DEFAULT_MOVES.map((m) => ({ ...m }))
  );
  const [showErrors, setShowErrors] = useState(false);

  const payload = useMemo(
    () => ({
      version: 1,
      headline: headline.trim(),
      description: description.trim(),
      defaultMove,
      allowCustomGlb,
      moves: moves.map((m) => ({
        id: m.id,
        label: m.label.trim(),
        ...(m.tempo?.trim() ? { tempo: m.tempo.trim() } : {}),
      })),
    }),
    [headline, description, defaultMove, allowCustomGlb, moves]
  );

  const baseline = useRef<string | null>(null);
  if (baseline.current === null) baseline.current = fingerprint(payload);
  const dirty = fingerprint(payload) !== baseline.current;
  useReportDirty(dirty, onDirtyChange);

  const errors = useMemo(() => validateJsonSection("ar-studio", payload).errors, [payload]);
  const updateMove = (index: number, patch: Partial<ArStudioMove>) =>
    setMoves((list) => list.map((m, i) => (i === index ? { ...m, ...patch } : m)));

  const togglePreset = (id: ArDancePreset, enabled: boolean) => {
    setMoves((list) => {
      if (enabled) {
        if (list.some((m) => m.id === id) || list.length >= 4) return list;
        return [...list, { id, label: PRESET_DEFAULTS[id].label, tempo: PRESET_DEFAULTS[id].tempo }];
      }
      if (list.length <= 3) return list;
      const next = list.filter((m) => m.id !== id);
      if (defaultMove === id && next[0]) setDefaultMove(next[0].id);
      return next;
    });
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        Configure the 3D dancing stage, AR viewer mode, and client-side .glb model previewer. Visitors can switch
        between 3–4 dance routines, launch WebXR or camera AR, and load their own .glb files in the browser.
      </p>

      <Field label="Headline" htmlFor="ar-headline" hint="Up to 120 characters." counter={{ value: headline.length, max: 120 }}>
        <Input id="ar-headline" maxLength={120} value={headline} onChange={(e) => setHeadline(e.target.value)} />
      </Field>

      <Field label="Description" htmlFor="ar-desc" hint="Up to 300 characters." counter={{ value: description.length, max: 300 }}>
        <Textarea id="ar-desc" rows={3} maxLength={300} value={description} onChange={(e) => setDescription(e.target.value)} />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Starting dance move" htmlFor="ar-default-move">
          <Select id="ar-default-move" value={defaultMove} onChange={(e) => setDefaultMove(e.target.value as ArDancePreset)}>
            {moves.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label || PRESET_DEFAULTS[m.id].label}
              </option>
            ))}
          </Select>
        </Field>
        <div className="flex items-end pb-2">
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox"
              className="h-4 w-4"
              checked={allowCustomGlb}
              onChange={(e) => setAllowCustomGlb(e.target.checked)}
            />
            Allow visitors to upload any .glb file for AR viewing
          </label>
        </div>
      </div>

      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-[13px] font-bold uppercase tracking-wide text-muted">Dance moves (3 to 4)</h4>
          <div className="flex flex-wrap gap-2">
            {AR_DANCE_PRESETS.map((id) => {
              const active = moves.some((m) => m.id === id);
              return (
                <label key={id} className="flex items-center gap-1.5 text-xs font-medium">
                  <input
                    type="checkbox"
                    checked={active}
                    disabled={(active && moves.length <= 3) || (!active && moves.length >= 4)}
                    onChange={(e) => togglePreset(id, e.target.checked)}
                  />
                  {id}
                </label>
              );
            })}
          </div>
        </div>
        <div className="space-y-3">
          {moves.map((move, i) => (
            <div key={move.id} className="grid gap-3 rounded-lg border border-border bg-surface-2 p-3 sm:grid-cols-2">
              <Field label={`Move ${i + 1} (${move.id}) label`} htmlFor={`ar-move-${move.id}-label`} counter={{ value: move.label.length, max: 30 }}>
                <Input
                  id={`ar-move-${move.id}-label`}
                  maxLength={30}
                  value={move.label}
                  onChange={(e) => updateMove(i, { label: e.target.value })}
                />
              </Field>
              <Field label="Tempo tag (optional)" htmlFor={`ar-move-${move.id}-tempo`} counter={{ value: (move.tempo ?? "").length, max: 30 }}>
                <Input
                  id={`ar-move-${move.id}-tempo`}
                  maxLength={30}
                  placeholder="120 BPM"
                  value={move.tempo ?? ""}
                  onChange={(e) => updateMove(i, { tempo: e.target.value })}
                />
              </Field>
            </div>
          ))}
        </div>
      </Card>

      {showErrors && errors.length > 0 && (
        <ul role="alert" className="list-disc rounded-lg bg-danger-bg p-3 pl-7 text-sm text-danger">
          {errors.map((error) => (
            <li key={error}>{error}</li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" disabled={submitting} onClick={onCancel}>
          Cancel
        </Button>
        {dirty ? <span className="self-center text-[13px] font-semibold text-warning">Unsaved changes</span> : null}
        <Button
          variant="primary"
          loading={submitting}
          onClick={() => {
            setShowErrors(true);
            if (!errors.length) onSubmit(payload);
          }}
        >
          Save as a request
        </Button>
      </div>
    </div>
  );
}
