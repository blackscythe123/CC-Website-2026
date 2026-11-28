"use client";

import { useMemo, useRef, useState } from "react";
import { ROADMAP_STOPS, validateJsonSection, type Roadmap, type RoadmapStop } from "@coding-club/content-schema/sections";
import { fingerprint } from "@/lib/hooks/useStudioState";
import { Button, Card, Field, Input, Select, Textarea } from "@/components/ui";
import { useReportDirty } from "./useReportDirty";

const MODES = [
  { value: "road", label: "Road" },
  { value: "sea", label: "Sea" },
  { value: "rail", label: "Rail" },
];

const blankStop = (): RoadmapStop => ({ title: "", summary: "", practice: "", prerequisites: "" });

export default function RoadmapEditor({
  initial,
  submitting,
  onSubmit,
  onCancel,
  onDirtyChange,
}: {
  initial: Roadmap | null;
  submitting: boolean;
  onSubmit: (data: unknown) => void;
  onCancel: () => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const [mode, setMode] = useState<Roadmap["mode"]>(initial?.mode ?? "road");
  const [name, setName] = useState(initial?.name ?? "");
  const [stops, setStops] = useState<RoadmapStop[]>(() =>
    Array.from({ length: ROADMAP_STOPS }, (_, i) => ({ ...blankStop(), ...(initial?.stops?.[i] ?? {}) }))
  );
  const [showErrors, setShowErrors] = useState(false);

  const { data, errors } = useMemo(() => {
    const d = {
      version: 1,
      mode,
      name: name.trim(),
      stops: stops.map((s) => ({ title: s.title.trim(), summary: s.summary.trim(), practice: s.practice.trim(), prerequisites: s.prerequisites.trim() })),
    };
    return { data: d, errors: validateJsonSection("roadmap", d).errors };
  }, [mode, name, stops]);

  const baseline = useRef<string | null>(null);
  if (baseline.current === null) baseline.current = fingerprint(data);
  const dirty = fingerprint(data) !== baseline.current;
  useReportDirty(dirty, onDirtyChange);

  const setStop = (i: number, patch: Partial<RoadmapStop>) => setStops((ss) => ss.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const errFor = (path: string) => (showErrors ? errors.find((e) => e.startsWith(`${path} `)) ?? null : null);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Look of the roadmap" htmlFor="rm-mode" hint="Road, sea or rail: only changes how the path is drawn.">
          <Select id="rm-mode" value={mode} onChange={(e) => setMode(e.target.value as Roadmap["mode"])}>
            {MODES.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Roadmap name" htmlFor="rm-name" error={errFor("name")} counter={{ value: name.length, max: 60 }}>
          <Input id="rm-name" value={name} invalid={!!errFor("name")} onChange={(e) => setName(e.target.value)} />
        </Field>
      </div>

      {stops.map((s, i) => (
        <Card key={i} className="space-y-3">
          <h4 className="text-[13px] font-bold uppercase tracking-wide text-muted">
            Stop {i + 1} of {ROADMAP_STOPS}
          </h4>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Title" htmlFor={`rm-${i}-title`} error={errFor(`stops.${i}.title`)} counter={{ value: s.title.length, max: 60 }}>
              <Input id={`rm-${i}-title`} value={s.title} invalid={!!errFor(`stops.${i}.title`)} onChange={(e) => setStop(i, { title: e.target.value })} />
            </Field>
            <Field label="Needs first" htmlFor={`rm-${i}-pre`} error={errFor(`stops.${i}.prerequisites`)} counter={{ value: s.prerequisites.length, max: 160 }}>
              <Input id={`rm-${i}-pre`} value={s.prerequisites} invalid={!!errFor(`stops.${i}.prerequisites`)} onChange={(e) => setStop(i, { prerequisites: e.target.value })} />
            </Field>
            <Field label="What you learn here" htmlFor={`rm-${i}-sum`} error={errFor(`stops.${i}.summary`)} counter={{ value: s.summary.length, max: 300 }} className="sm:col-span-2">
              <Textarea id={`rm-${i}-sum`} rows={2} value={s.summary} invalid={!!errFor(`stops.${i}.summary`)} onChange={(e) => setStop(i, { summary: e.target.value })} />
            </Field>
            <Field label="What to practise" htmlFor={`rm-${i}-prac`} error={errFor(`stops.${i}.practice`)} counter={{ value: s.practice.length, max: 300 }} className="sm:col-span-2">
              <Textarea id={`rm-${i}-prac`} rows={2} value={s.practice} invalid={!!errFor(`stops.${i}.practice`)} onChange={(e) => setStop(i, { practice: e.target.value })} />
            </Field>
          </div>
        </Card>
      ))}

      {showErrors && errors.length ? (
        <ul className="list-disc space-y-0.5 rounded-lg bg-danger-bg p-3 pl-7 text-sm text-danger" role="alert">
          {errors.map((e) => (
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
            if (!errors.length) onSubmit(data);
          }}
        >
          Save as a request
        </Button>
      </div>
    </div>
  );
}
