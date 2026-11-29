"use client";

import { useEffect, useState } from "react";
import { Button, Dialog, Field, Textarea } from "@/components/ui";
import type { ReviewPr } from "@/lib/hooks/useReviewQueue";
import { REASON_TEMPLATES, applyReasonText, loadRecentReasons, saveRecentReason } from "./changeReasons";

export default function RequestChangesDialog({
  pr,
  bulkCount = 0,
  login,
  submitting,
  onCancel,
  onSubmit,
}: {
  /** One request being reviewed (null when closed or when sending to several). */
  pr: ReviewPr | null;
  /** More than 0 = one shared reason is sent to this many selected requests. */
  bulkCount?: number;
  /** Whose saved reasons to show and keep. */
  login: string;
  submitting: boolean;
  onCancel: () => void;
  onSubmit: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  const [recent, setRecent] = useState<string[]>([]);
  const open = Boolean(pr) || bulkCount > 0;
  useEffect(() => {
    setReason("");
    if (open) setRecent(loadRecentReasons(login));
  }, [pr?.number, bulkCount, open, login]);

  const send = () => {
    const clean = reason.trim();
    saveRecentReason(login, clean);
    onSubmit(clean);
  };

  return (
    <Dialog
      open={open}
      onClose={submitting ? () => {} : onCancel}
      title={pr ? `Request changes on request #${pr.number}` : `Request changes on ${bulkCount} requests`}
      description={
        pr ? (
          <>Your feedback is saved on the request and shown to @{pr.author} in their editor.</>
        ) : (
          <>The same feedback is saved on each of the {bulkCount} selected requests and shown to each author in their editor.</>
        )
      }
      footer={
        <>
          <Button onClick={onCancel} disabled={submitting}>
            Cancel
          </Button>
          <Button variant="primary" loading={submitting} disabled={!reason.trim()} onClick={send}>
            Send feedback
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div>
          <p className="text-[13px] font-semibold text-muted">Quick reasons</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {REASON_TEMPLATES.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setReason((cur) => applyReasonText(cur, t))}
                className="rounded-full border border-border bg-surface px-2.5 py-1 text-left text-xs font-medium transition hover:bg-surface-2"
              >
                {t}
              </button>
            ))}
          </div>
        </div>
        {recent.length ? (
          <div>
            <p className="text-[13px] font-semibold text-muted">Your recent reasons</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {recent.map((t) => (
                <button
                  key={t}
                  type="button"
                  title={t}
                  onClick={() => setReason((cur) => applyReasonText(cur, t))}
                  className="max-w-full truncate rounded-full border border-border bg-bg px-2.5 py-1 text-xs font-medium transition hover:bg-surface-2"
                >
                  {t.length > 60 ? `${t.slice(0, 57)}...` : t}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        <Field label="What should change?" htmlFor="changes-reason" hint="Be specific — point to sections, code samples or images.">
          <Textarea
            id="changes-reason"
            rows={5}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Please add a section on cache invalidation and fix the code sample in step 3."
            data-autofocus
          />
        </Field>
      </div>
    </Dialog>
  );
}
