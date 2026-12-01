"use client";

import { useEffect, useState } from "react";
import { ImageOff } from "lucide-react";
import { imagePreviewSrc } from "@/lib/imagePreview";

/** A small preview of an image field's picture, so editors see the photo and not only its file path. */
export default function ImagePreview({ value, pending, label }: { value: string; pending?: { filename: string; base64: string } | null; label: string }) {
  const src = imagePreviewSrc(value, pending);
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [src]);
  if (!src) return null;
  return (
    <div className="flex items-center gap-3">
      {broken ? (
        <div role="img" aria-label={`${label}: couldn't load this picture`} className="flex h-24 w-24 shrink-0 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-border bg-surface-2 text-center text-[11px] text-muted">
          <ImageOff className="h-5 w-5" aria-hidden />
          Couldn&apos;t load
        </div>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- previews come from the main site or an editor's own file
        <img src={src} alt={`${label} preview`} onError={() => setBroken(true)} className="h-24 w-24 shrink-0 rounded-lg border border-border bg-surface-2 object-cover" />
      )}
      {broken ? <p className="text-[13px] text-muted">Check the link or upload the picture again.</p> : null}
    </div>
  );
}
