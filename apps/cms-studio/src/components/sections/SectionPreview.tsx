"use client";
import { useEffect, useRef, useState } from "react";
import { PREVIEW_MESSAGE, PREVIEW_PATH, type PreviewModel } from "./previewModel";

/** A live preview of a section edit, drawn in a frame by the sites' own components (their styles stay out of the Studio). */
export default function SectionPreview({ model, label, height = 420 }: { model: PreviewModel; label: string; height?: number }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const onReady = (e: MessageEvent) => {
      if (e.origin === window.location.origin && e.source === frame.current?.contentWindow && (e.data as { type?: string })?.type === `${PREVIEW_MESSAGE}-ready`) setReady(true);
    };
    window.addEventListener("message", onReady);
    return () => window.removeEventListener("message", onReady);
  }, []);
  useEffect(() => {
    if (ready) frame.current?.contentWindow?.postMessage({ type: PREVIEW_MESSAGE, model }, window.location.origin);
  }, [ready, model]);
  return (
    <figure className="space-y-1.5">
      <figcaption className="text-sm font-bold">
        Preview: {label} <span className="font-normal text-muted">(updates as you type; nothing is saved until you save a request)</span>
      </figcaption>
      <iframe ref={frame} src={PREVIEW_PATH} title={`Preview of ${label}`} className="w-full rounded-lg border border-border bg-white" style={{ height }} />
    </figure>
  );
}
