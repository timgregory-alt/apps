"use client";

import { useState, useTransition } from "react";
import { sendMemberEmailAction, type EmailAudience } from "@/app/admin/email/actions";
import { CenteredDialog } from "@/components/ui/CenteredDialog";
import { Button } from "@/components/ui/Button";

export function EmailMembersForm({
  allCount,
  noCheckinCount,
  defaultSubject,
  defaultHtml,
  resendConfigured,
}: {
  allCount: number;
  noCheckinCount: number;
  defaultSubject: string;
  defaultHtml: string;
  resendConfigured: boolean;
}) {
  const [audience, setAudience] = useState<EmailAudience>("no_checkin");
  const [subject, setSubject] = useState(defaultSubject);
  const [html, setHtml] = useState(defaultHtml);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [result, setResult] = useState<{ sent: number; failed: number } | { error: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const recipientCount = audience === "all" ? allCount : noCheckinCount;

  function send() {
    setConfirmOpen(false);
    setResult(null);
    startTransition(async () => {
      const res = await sendMemberEmailAction(audience, subject, html);
      setResult(res);
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="rounded-2xl border border-[var(--color-line)] bg-white p-5">
        <p className="text-xs font-medium uppercase tracking-wide text-[var(--color-charcoal)]/50">Audience</p>
        <div className="mt-2 flex flex-col gap-2">
          <label className="flex items-center gap-2 text-sm text-[var(--color-charcoal)]">
            <input
              type="radio"
              checked={audience === "no_checkin"}
              onChange={() => setAudience("no_checkin")}
            />
            Signed up, never checked in ({noCheckinCount})
          </label>
          <label className="flex items-center gap-2 text-sm text-[var(--color-charcoal)]">
            <input type="radio" checked={audience === "all"} onChange={() => setAudience("all")} />
            All members ({allCount})
          </label>
        </div>
      </div>

      <div className="rounded-2xl border border-[var(--color-line)] bg-white p-5">
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-medium uppercase tracking-wide text-[var(--color-charcoal)]/50">
            Subject
          </span>
          <input
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="rounded-xl border border-[var(--color-line)] px-3 py-2 text-sm text-[var(--color-charcoal)] outline-none focus:border-[var(--color-gold)]"
          />
        </label>
      </div>

      <div className="rounded-2xl border border-[var(--color-line)] bg-white p-5">
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-medium uppercase tracking-wide text-[var(--color-charcoal)]/50">
            HTML Body
          </span>
          <textarea
            value={html}
            onChange={(e) => setHtml(e.target.value)}
            rows={14}
            className="rounded-xl border border-[var(--color-line)] px-3 py-2 font-mono text-xs text-[var(--color-charcoal)] outline-none focus:border-[var(--color-gold)]"
          />
          <span className="text-xs text-[var(--color-charcoal)]/45">
            Use <code>{"{{name}}"}</code> anywhere you want the recipient&rsquo;s name inserted.
          </span>
        </label>
      </div>

      {result && "error" in result && (
        <p className="text-sm text-[var(--color-burgundy)]">{result.error}</p>
      )}
      {result && "sent" in result && (
        <p className="text-sm text-[var(--color-charcoal)]/70">
          Sent to {result.sent} {result.sent === 1 ? "person" : "people"}
          {result.failed > 0 ? ` — ${result.failed} failed.` : "."}
        </p>
      )}

      <Button
        onClick={() => setConfirmOpen(true)}
        disabled={!resendConfigured || isPending || recipientCount === 0}
      >
        {isPending ? "Sending…" : `Send to ${recipientCount} ${recipientCount === 1 ? "Person" : "People"}`}
      </Button>

      <CenteredDialog open={confirmOpen} onClose={() => setConfirmOpen(false)} labelledBy="confirm-send-title">
        <div className="flex flex-col items-center text-center">
          <h2 id="confirm-send-title" className="font-serif-display text-2xl text-[var(--color-charcoal)]">
            Send this email now?
          </h2>
          <p className="mt-2 max-w-[36ch] text-sm text-[var(--color-charcoal)]/65">
            This will immediately send to all {recipientCount} people currently matching this
            audience. This can&rsquo;t be undone.
          </p>
          <div className="mt-6 flex w-full flex-col gap-2.5">
            <Button fullWidth onClick={send}>
              Yes, Send Now
            </Button>
            <Button variant="ghost" fullWidth onClick={() => setConfirmOpen(false)}>
              Cancel
            </Button>
          </div>
        </div>
      </CenteredDialog>
    </div>
  );
}
