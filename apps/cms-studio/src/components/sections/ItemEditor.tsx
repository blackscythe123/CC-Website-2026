"use client";

import { useMemo, useRef, useState } from "react";
import { ImagePlus, Plus, Trash2, X } from "lucide-react";
import { ITEM_SLUG_MAX, ITEM_SLUG_RE, validateItem, type SectionType } from "@coding-club/content-schema/sections";
import { Button, Field, IconButton, Input, Select, Textarea } from "@/components/ui";
import { imagesTooLarge } from "@/lib/hooks/apiClient";
import { fingerprint } from "@/lib/hooks/useStudioState";
import { imageProblem, sentence } from "./sectionsState";
import { useReportDirty } from "./useReportDirty";
import ImagePreview from "./ImagePreview";
import SectionPreview from "./SectionPreview";
import { draftForPreview, type PreviewItem, type PreviewModel } from "./previewModel";
import { losslessWebpIfSmaller } from "@/lib/losslessPng";
import { buildFrontmatter, formFromItem, removePersonPortrait, slugify, TYPE_FORMS, type FieldDef, type FormState } from "./sectionForms";

export interface ItemSubmit {
  slug: string;
  frontmatter: Record<string, unknown>;
  body: string;
  images: { field: "poster" | "photo" | `people.${number}.photo`; filename: string; base64: string }[];
}

function readBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] || "");
    r.onerror = () => reject(new Error("Couldn't read that file"));
    r.readAsDataURL(file);
  });
}

/** Form for one item (event, project, hall of fame entry, resource, person). The fields come from TYPE_FORMS. */
export default function ItemEditor({
  type,
  scope,
  mode,
  initial,
  initialImages,
  submitLabel = "Save as a request",
  submitting,
  onSubmit,
  onCancel,
  onDirtyChange,
  preview,
}: {
  type: SectionType;
  scope: string;
  mode: "create" | "edit";
  initial?: { slug: string; frontmatter: Record<string, unknown>; body: string };
  /** Pictures already chosen for this item (when editing a pending change). */
  initialImages?: ItemSubmit["images"];
  submitLabel?: string;
  submitting: boolean;
  onSubmit: (s: ItemSubmit) => void;
  onCancel: () => void;
  /** Tells the screen whether there is unsaved work (so it can ask before throwing it away). */
  onDirtyChange?: (dirty: boolean) => void;
  /** Builds the live preview of the section with this item as it is now (owner rule 2026-12-03). */
  preview?: (draft: { item: PreviewItem; missing: string[]; pictures: Record<string, string> }) => PreviewModel;
}) {
  const def = TYPE_FORMS[type]!;
  const [form, setForm] = useState<FormState>(() => (initial ? formFromItem(type, initial.frontmatter, initial.body) : formFromItem(type, {}, "")));
  const [slug, setSlug] = useState(initial?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(false);
  const [pending, setPending] = useState<Record<string, { filename: string; base64: string }>>(() =>
    Object.fromEntries((initialImages ?? []).map((i) => [i.field, { filename: i.filename, base64: i.base64 }]))
  );
  const [imageError, setImageError] = useState<string | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const fileRefs = useRef<Record<string, HTMLInputElement | null>>({});
  // Everything the person can change, as one comparable value: what was loaded vs what is on screen now.
  const snapshot = () => fingerprint({ slug: mode === "create" ? slug : "", form, pictures: Object.entries(pending).map(([k, v]) => [k, v.filename]) });
  const baseline = useRef<string | null>(null);
  if (baseline.current === null) baseline.current = snapshot();
  const dirty = snapshot() !== baseline.current;
  useReportDirty(dirty, onDirtyChange);

  const setValue = (key: string, value: string) => {
    setForm((f) => {
      const person = /^people\.([0-7])\.photo$/.exec(key);
      const next = person ? {...f,people:f.people.map((p,i)=>i===Number(person[1])?{...p,photo:value}:p)} : { ...f, values: { ...f.values, [key]: value } };
      return next;
    });
    if (mode === "create" && !slugTouched && key === def.titleKey) setSlug(slugify(value, ITEM_SLUG_MAX));
  };

  const { errors, frontmatter } = useMemo(() => {
    const fm = buildFrontmatter(type, form);
    const toValidate = { ...fm };
    for (const k of Object.keys(pending)) {
      const person = /^people\.([0-7])\.photo$/.exec(k);
      if (person && Array.isArray(toValidate.people)) {
        toValidate.people = toValidate.people.map((p: {name:string;photo?:string}, i:number) => i === Number(person[1]) ? {...p,photo:`/uploads/sections/${scope}/pending.png`} : p);
      } else toValidate[k] = `/uploads/sections/${scope}/pending.png`;
    }
    const errs: string[] = [];
    if (mode === "create" && (!ITEM_SLUG_RE.test(slug) || slug.length > ITEM_SLUG_MAX)) {
      errs.push(`Short name: use lowercase words joined by dashes, at most ${ITEM_SLUG_MAX} characters.`);
    }
    const r = validateItem(type, mode === "create" ? slug || "x" : slug, toValidate, form.body);
    if (!r.ok) errs.push(...r.errors.filter((e) => !e.startsWith("File name")));
    return { errors: errs, frontmatter: fm };
  }, [type, form, slug, pending, scope, mode]);

  // The section as the site will show it, with this item as typed so far (pictures picked from the computer included).
  const previewModel = useMemo(() => {
    if (!preview) return null;
    const today = new Date().toISOString().slice(0, 10);
    const pictures = Object.fromEntries(Object.entries(pending).map(([k, v]) => [k, `data:${pictureType(v.filename)};base64,${v.base64}`]));
    return preview({ ...draftForPreview(type, form, mode === "create" ? slug : initial?.slug ?? slug, today), pictures });
  }, [preview, type, form, slug, mode, initial?.slug, pending]);

  const fieldError = (key: string) => (showErrors ? errors.find((e) => e.startsWith(`${key} `)) ?? null : null);
  const knownKeys = def.fields.map((f) => f.key);
  const otherErrors = showErrors
    ? errors.filter((e) => !knownKeys.some((k) => e.startsWith(`${k} `)) && !e.startsWith("Short name") && !(def.people && e.startsWith("people")))
    : [];
  const peopleError = showErrors ? errors.find((e) => e.startsWith("people")) ?? null : null;
  const slugError = showErrors ? errors.find((e) => e.startsWith("Short name")) ?? null : null;

  const pickFile = async (field: FieldDef, file: File | undefined) => {
    if (!file || !field.upload) return;
    setImageError(null);
    const problem = imageProblem(file.name, file.size);
    if (problem) return setImageError(problem);
    try {
      // A PNG is swapped for a smaller WebP only when every pixel is identical; anything else uploads as picked.
      const upload = await losslessWebpIfSmaller(file);
      const base64 = await readBase64(upload);
      setPending((p) => ({ ...p, [field.key]: { filename: upload.name, base64 } }));
      setValue(field.key, "");
    } catch (err) {
      setImageError("Couldn't read that picture. Try another one.");
    }
  };

  const submit = () => {
    setShowErrors(true);
    if (errors.length) return;
    const images = Object.entries(pending).map(([field, v]) => ({ field: field as ItemSubmit["images"][number]["field"], filename: v.filename, base64: v.base64 }));
    if (imagesTooLarge(images)) return setImageError("These pictures are too big to send together (about 4 MB in total). Remove one or pick smaller ones.");
    setImageError(null);
    onSubmit({ slug, frontmatter, body: form.body, images });
  };

  const renderField = (f: FieldDef) => {
    const id = `f-${f.key}`;
    const person = /^people\.([0-7])\.photo$/.exec(f.key);
    const value = person ? form.people[Number(person[1])]?.photo ?? "" : form.values[f.key] ?? "";
    const err = fieldError(f.key);
    const counter = f.max && (f.kind === "text" || f.kind === "textarea") ? { value: value.length, max: f.max } : undefined;
    let control;
    if (f.kind === "boolean") {
      control = <input id={id} type="checkbox" checked={value === "true"} onChange={e=>setValue(f.key,String(e.target.checked))} />;
    } else if (f.kind === "textarea") {
      control = <Textarea id={id} rows={3} value={value} invalid={!!err} onChange={(e) => setValue(f.key, e.target.value)} />;
    } else if (f.kind === "list") {
      control = <Textarea id={id} rows={4} value={value} invalid={!!err} onChange={(e) => setValue(f.key, e.target.value)} />;
    } else if (f.kind === "select") {
      control = (
        <Select id={id} value={value} invalid={!!err} onChange={(e) => setValue(f.key, e.target.value)}>
          {f.required ? null : <option value="">Not set</option>}
          {f.options!.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      );
    } else if (f.kind === "image") {
      const p = pending[f.key];
      control = (
        <div className="space-y-2">
          <ImagePreview value={value} pending={p} label={f.label} />
          {p ? (
            <div className="flex items-center gap-2 rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm">
              <ImagePlus className="h-4 w-4 text-muted" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{p.filename} (saved with the request)</span>
              <IconButton
                icon={X}
                label="Remove picture"
                onClick={() => {
                  setImageError(null);
                  setPending((prev) => Object.fromEntries(Object.entries(prev).filter(([k]) => k !== f.key)));
                }}
              />
            </div>
          ) : (
            <Input id={id} type="url" placeholder="https://.../picture.jpg" value={value} invalid={!!err} onChange={(e) => setValue(f.key, e.target.value)} />
          )}
          {f.upload && !p ? (
            <>
              <input
                ref={(el) => {
                  fileRefs.current[f.key] = el;
                }}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="sr-only"
                aria-label={`Upload ${f.label.toLowerCase()}`}
                onChange={(e) => {
                  void pickFile(f, e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              <Button size="sm" icon={ImagePlus} onClick={() => fileRefs.current[f.key]?.click()}>
                Upload a picture
              </Button>
            </>
          ) : null}
        </div>
      );
    } else {
      const inputType = f.kind === "url" ? "url" : f.kind === "date" ? "date" : f.kind === "time" ? "time" : f.kind === "number" ? "number" : "text";
      control = (
        <Input id={id} type={inputType} min={f.min} step={f.step} placeholder={f.placeholder} value={value} invalid={!!err} onChange={(e) => setValue(f.key, e.target.value)} />
      );
    }
    return (
      <Field
        key={f.key}
        label={
          <>
            {f.label}
            {f.required ? null : <span className="ml-1 font-normal text-muted">(optional)</span>}
          </>
        }
        htmlFor={f.kind === "image" && pending[f.key] ? `${id}-x` : id}
        hint={f.hint}
        error={err}
        counter={counter}
        className={f.kind === "textarea" || f.kind === "list" || f.kind === "image" ? "sm:col-span-2" : ""}
      >
        {control}
      </Field>
    );
  };

  return (
    <div className="space-y-4">
      {mode === "create" ? (
        <Field
          label="Short name"
          htmlFor="f-slug"
          hint="Used in the web address. Lowercase words joined by dashes. It can't be changed later."
          error={slugError}
        >
          <Input
            id="f-slug"
            value={slug}
            invalid={!!slugError}
            onChange={(e) => {
              setSlugTouched(true);
              setSlug(e.target.value);
            }}
          />
        </Field>
      ) : (
        <p className="text-[13px] text-muted">
          Short name: <span className="font-mono">{slug}</span> (can&apos;t be changed)
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">{def.fields.filter((f) => !f.hidden).map(renderField)}</div>

      {def.people ? (
        <fieldset className="space-y-2">
          <legend className="mb-1.5 text-[13px] font-semibold">Honourees (one person for an individual achievement)</legend>
          {form.people.map((p, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">
              <Input
                aria-label={`Person ${i + 1} name`}
                placeholder="Name"
                className="min-w-0 flex-1 basis-40"
                value={p.name}
                onChange={(e) => {const name=e.target.value;setForm((f) => ({ ...f, people: f.people.map((x, j) => (j === i ? { ...x, name } : x)) }));if(i===0&&mode==="create"&&!slugTouched&&!form.values.team)setSlug(slugify(name,ITEM_SLUG_MAX));}}
              />
              {renderField({key:`people.${i}.photo`,label:`Person ${i+1} portrait`,kind:"image",upload:"photo",hint:"Upload a portrait or paste an HTTPS image link (optional)."})}
              <IconButton
                icon={Trash2}
                label={`Remove person ${i + 1}`}
                onClick={() => {setForm((f) => ({ ...f, people: f.people.filter((_, j) => j !== i) }));setPending(old=>removePersonPortrait(old,i));}}
              />
            </div>
          ))}
          {peopleError ? <p className="text-xs font-medium text-danger">{peopleError}</p> : null}
          {form.people.length < 8 ? (
            <Button size="sm" icon={Plus} onClick={() => setForm((f) => ({ ...f, people: [...f.people, { name: "", photo: "" }] }))}>
              Add a person
            </Button>
          ) : null}
        </fieldset>
      ) : null}

      {def.bodyLabel ? (
        <Field label={<>{def.bodyLabel}<span className="ml-1 font-normal text-muted">(optional)</span></>} htmlFor="f-body" hint="Plain text or Markdown.">
          <Textarea id="f-body" rows={8} value={form.body} onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))} />
        </Field>
      ) : null}

      {imageError ? <p className="text-sm font-medium text-danger">{imageError}</p> : null}
      {otherErrors.length ? (
        <ul className="list-disc space-y-0.5 rounded-lg bg-danger-bg p-3 pl-7 text-sm text-danger" role="alert">
          {otherErrors.map((e) => (
            <li key={e}>{sentence(e)}</li>
          ))}
        </ul>
      ) : null}
      {showErrors && errors.length ? <p className="text-sm font-medium text-danger">Please fix the highlighted parts, then save again.</p> : null}

      {previewModel ? <SectionPreview model={previewModel} label={`this ${def.noun} on the site`} height={560} /> : null}

      <div className="flex flex-wrap justify-end gap-2">
        <Button onClick={onCancel} disabled={submitting}>
          Cancel
        </Button>
        {dirty ? <span className="self-center text-[13px] font-semibold text-warning">Unsaved changes</span> : null}
        <Button variant="primary" loading={submitting} disabled={!dirty} onClick={submit}>
          {submitLabel}
        </Button>
      </div>
    </div>
  );
}

/** The picture's type from its file name, for showing a picked file in the preview. */
function pictureType(filename: string): string {
  const ext = filename.split(".").pop()?.toLowerCase();
  return ext === "jpg" || ext === "jpeg" ? "image/jpeg" : ext === "webp" ? "image/webp" : ext === "gif" ? "image/gif" : "image/png";
}
