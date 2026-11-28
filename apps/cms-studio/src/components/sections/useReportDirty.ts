"use client";
import { useEffect } from "react";

/** Tell the screen whether this part has unsaved work, and that it has none once it goes away. */
export function useReportDirty(dirty: boolean, report?: (dirty: boolean) => void) {
  useEffect(() => {
    report?.(dirty);
  }, [dirty, report]);
  useEffect(() => () => report?.(false), [report]);
}
