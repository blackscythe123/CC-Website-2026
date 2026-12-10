"use client";

import { useMemo, useRef, useState } from "react";
import { ROADMAP_STOPS, validateJsonSection, type Roadmap, type RoadmapStop } from "@coding-club/content-schema/sections";
import { fingerprint } from "@/lib/hooks/useStudioState";
import { TRACK_VERTICALS } from "@coding-club/content-schema/tracks";
import { Button, Card, Field, Input, Select, Textarea } from "@/components/ui";
import { readApiJson } from "@/lib/hooks/apiClient";
import { scopeName } from "./sectionForms";
import { parseStopLines, roadmapToCopy, stopLinesSummary } from "./roadmapTools";
import SectionPreview from "./SectionPreview";
import type { PreviewModel } from "./previewModel";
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
  scope,
  preview,
}: {
  /** The vertical being edited; "Copy from another vertical" offers the others. */
  scope?: string;
  initial: Roadmap | null;
  submitting: boolean;
  onSubmit: (data: unknown) => void;
  onCancel: () => void;
  onDirtyChange?: (dirty: boolean) => void;
  /** Builds the live preview of the section from what is on screen now (owner rule 2026-12-03). */
  preview?: (json: unknown) => PreviewModel;
}) {
  const [mode, setMode] = useState<Roadmap["mode"]>(initial?.mode ?? "road");
  const [guideResource, setGuideResource] = useState(initial?.guideResource ?? "");
  const [name, setName] = useState(initial?.name ?? "");
  const [stops, setStops] = useState<RoadmapStop[]>(() =>
    Array.from({ length: ROADMAP_STOPS }, (_, i) => ({ ...blankStop(), ...(initial?.stops?.[i] ?? {}) }))
  );
  const [showErrors, setShowErrors] = useState(false);
  const [tools, setTools] = useState<"none" | "copy" | "paste">("none");
  const [source, setSource] = useState("");
  const [copying, setCopying] = useState(false);
  const [pasted, setPasted] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [before, setBefore] = useState<{ mode: Roadmap["mode"]; name: string; stops: RoadmapStop[] } | null>(null);
  const others = TRACK_VERTICALS.filter((v) => v !== scope);
  const parsedStops = useMemo(() => parseStopLines(pasted), [pasted]);

  const keepForUndo = () => setBefore({ mode, name, stops });
  const copyFrom = async () => {
    if (!source) return;
    setCopying(true);
    setNote(null);
    try {
      const { ok, data } = await readApiJson(await fetch(`/api/sections/content?scope=${encodeURIComponent(source)}&type=roadmap`));
      if (!ok) throw new Error(data.error || "Couldn't load that roadmap.");
      const r = roadmapToCopy(data.data);
      if (!r.ok) return setNote(r.reason);
      keepForUndo();
      setMode(r.roadmap.mode);
      setName(r.roadmap.name);
      setStops(r.roadmap.stops);
      setNote(`Copied the roadmap from ${scopeName(source)}. Change anything you like, then save as a request.`);
      setTools("none");
    } catch (err) {
      setNote(err instanceof Error ? err.message : "Couldn't load that roadmap.");
    } finally {
      setCopying(false);
    }
  };

  const { data, errors } = useMemo(() => {
    const d = {
      version: 1,
      mode,
      name: name.trim(),
      ...(guideResource.trim() ? {guideResource:guideResource.trim()} : {}),
      stops: stops.map((s) => ({ title: s.title.trim(), summary: s.summary.trim(), practice: s.practice.trim(), prerequisites: s.prerequisites.trim(), ...(s.trackSlug?.trim()?{trackSlug:s.trackSlug.trim()}:{}), ...(s.resourceSlugs?.length?{resourceSlugs:s.resourceSlugs.map(x=>x.trim()).filter(Boolean)}:{}) })),
    };
    return { data: d, errors: validateJsonSection("roadmap", d).errors };
  }, [mode, name, stops, guideResource]);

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

      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          {scope ? (
            <Button size="sm" aria-pressed={tools === "copy"} onClick={() => setTools((t) => (t === "copy" ? "none" : "copy"))}>
              Copy from another vertical
            </Button>
          ) : null}
          <Button size="sm" aria-pressed={tools === "paste"} onClick={() => setTools((t) => (t === "paste" ? "none" : "paste"))}>
            Paste 5 stops
          </Button>
          {before ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setMode(before.mode);
                setName(before.name);
                setStops(before.stops);
                setBefore(null);
                setNote(null);
              }}
            >
              Undo
            </Button>
          ) : null}
        </div>
        {tools === "copy" ? (
          <div className="flex flex-wrap items-end gap-2 rounded-lg border border-border bg-surface-2 p-3">
            <Field label="Copy the published roadmap of" htmlFor="rm-source" className="w-64">
              <Select id="rm-source" value={source} onChange={(e) => setSource(e.target.value)}>
                <option value="">Pick a vertical...</option>
                {others.map((v) => (
                  <option key={v} value={v}>
                    {scopeName(v)}
                  </option>
                ))}
              </Select>
            </Field>
            <Button size="sm" variant="primary" disabled={!source} loading={copying} onClick={() => void copyFrom()}>
              Copy it here
            </Button>
            <p className="basis-full text-xs text-muted">This replaces the name and all five stops below. Nothing is saved until you save as a request.</p>
          </div>
        ) : null}
        {tools === "paste" ? (
          <div className="space-y-2 rounded-lg border border-border bg-surface-2 p-3">
            <label htmlFor="rm-paste" className="block text-[13px] font-semibold">
              One stop per line: title | what you learn | what to practise | needs first
            </label>
            <Textarea id="rm-paste" rows={6} value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder={"Basics | Variables and loops | Small programs | None\nData structures | Lists and maps"} />
            <p className="text-xs text-muted" aria-live="polite">{stopLinesSummary(parsedStops)} Only the title is needed on each line.</p>
            {parsedStops.problems.length ? (
              <ul className="list-disc pl-5 text-[13px] text-danger">
                {parsedStops.problems.map((p, i) => (
                  <li key={i}>
                    Line {p.line}: {p.reason}
                  </li>
                ))}
              </ul>
            ) : null}
            <Button
              size="sm"
              variant="primary"
              disabled={parsedStops.found === 0}
              onClick={() => {
                keepForUndo();
                setStops(parsedStops.stops);
                setNote(`Filled ${parsedStops.found} stop${parsedStops.found === 1 ? "" : "s"}.`);
                setPasted("");
                setTools("none");
              }}
            >
              Fill the stops
            </Button>
          </div>
        ) : null}
        {note ? <p className="text-[13px] text-muted" role="status">{note}</p> : null}
      </div>

      <Field label="Detailed guide resource (optional)" htmlFor="rm-guide" hint="The file name of a published resource, without .md. Its title and link are used on the roadmap." error={errFor("guideResource")}><Input id="rm-guide" value={guideResource} onChange={e=>setGuideResource(e.target.value)}/></Field>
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
            <Field label="Learning track (optional)" htmlFor={`rm-${i}-track`} hint="Published track file name, without .json. Links appear once the track exists." error={errFor(`stops.${i}.trackSlug`)}><Input id={`rm-${i}-track`} value={s.trackSlug||""} onChange={e=>setStop(i,{trackSlug:e.target.value})}/></Field>
            <Field label="Resource Room cards (optional)" htmlFor={`rm-${i}-resources`} hint="Comma-separated resource file names, without .md." error={errFor(`stops.${i}.resourceSlugs`)}><Input id={`rm-${i}-resources`} value={(s.resourceSlugs||[]).join(", ")} onChange={e=>setStop(i,{resourceSlugs:e.target.value.split(",").map(x=>x.trim())})}/></Field>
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
      {preview ? <SectionPreview model={preview(data)} label="the roadmap on the site" height={620} /> : null}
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
