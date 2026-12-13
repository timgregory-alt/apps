"use client";

import { useMemo, useState, useTransition } from "react";
import { sendMemberEmailAction, sendTestEmailAction, type EmailAudience } from "@/app/admin/email/actions";
import { CenteredDialog } from "@/components/ui/CenteredDialog";
import { Button } from "@/components/ui/Button";

interface MemberOption {
  id: string;
  name: string | null;
  email: string;
}

interface EmailTemplate {
  label: string;
  subject: string;
  html: string;
}

export function EmailMembersForm({
  members,
  noCheckinIds,
  templates,
  resendConfigured,
}: {
  members: MemberOption[];
  noCheckinIds: string[];
  templates: EmailTemplate[];
  resendConfigured: boolean;
}) {
  const noCheckinIdSet = useMemo(() => new Set(noCheckinIds), [noCheckinIds]);
  const [audience, setAudience] = useState<EmailAudience>("no_checkin");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [subject, setSubject] = useState(templates[0]?.subject ?? "");
  const [html, setHtml] = useState(templates[0]?.html ?? "");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [result, setResult] = useState<{ sent: number; failed: number } | { error: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const [testEmail, setTestEmail] = useState("");
  const [testResult, setTestResult] = useState<{ sent: number; failed: number } | { error: string } | null>(
    null
  );
  const [isTestPending, startTestTransition] = useTransition();

  function sendTest() {
    setTestResult(null);
    startTestTransition(async () => {
      const res = await sendTestEmailAction(testEmail, subject, html);
      setTestResult(res);
    });
  }

  const allCount = members.length;
  const noCheckinCount = noCheckinIds.length;
  const recipientCount =
    audience === "all" ? allCount : audience === "no_checkin" ? noCheckinCount : selectedIds.size;

  function toggleMember(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function send() {
    setConfirmOpen(false);
    setResult(null);
    startTransition(async () => {
      const res = await sendMemberEmailAction(
        audience,
        subject,
        html,
        audience === "custom" ? Array.from(selectedIds) : undefined
      );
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
          <label className="flex items-center gap-2 text-sm text-[var(--color-charcoal)]">
            <input type="radio" checked={audience === "custom"} onChange={() => setAudience("custom")} />
            Pick specific people ({selectedIds.size} selected)
          </label>
        </div>

        {audience === "custom" && (
          <div className="mt-3 flex flex-col gap-2 border-t border-[var(--color-line)] pt-3">
            <div className="flex gap-3 text-xs">
              <button
                type="button"
                onClick={() => setSelectedIds(new Set(members.map((m) => m.id)))}
                className="font-medium text-[var(--color-burgundy)] hover:underline"
              >
                Select all
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="font-medium text-[var(--color-charcoal)]/55 hover:underline"
              >
                Clear
              </button>
            </div>
            <div className="flex max-h-72 flex-col gap-0.5 overflow-y-auto rounded-xl border border-[var(--color-line)] p-2">
              {members.length === 0 ? (
                <p className="p-2 text-sm text-[var(--color-charcoal)]/45">No members yet.</p>
              ) : (
                members.map((m) => (
                  <label
                    key={m.id}
                    className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-[var(--color-charcoal)] hover:bg-black/[0.03]"
                  >
                    <input
                      type="checkbox"
                      checked={selectedIds.has(m.id)}
                      onChange={() => toggleMember(m.id)}
                    />
                    <span className="min-w-0 flex-1 truncate">
                      {m.name || "(no name)"} <span className="text-[var(--color-charcoal)]/45">{m.email}</span>
                      {noCheckinIdSet.has(m.id) && (
                        <span className="ml-1.5 text-[0.65rem] uppercase tracking-wide text-[var(--color-burgundy)]/60">
                          never checked in
                        </span>
                      )}
                    </span>
                  </label>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {templates.length > 1 && (
        <div className="rounded-2xl border border-[var(--color-line)] bg-white p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-[var(--color-charcoal)]/50">
            Load a Template
          </p>
          <p className="mt-1 text-xs text-[var(--color-charcoal)]/45">
            Overwrites the Subject and HTML Body below — loaded fresh from what&rsquo;s actually
            scheduled right now.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {templates.map((t) => (
              <Button
                key={t.label}
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setSubject(t.subject);
                  setHtml(t.html);
                }}
              >
                {t.label}
              </Button>
            ))}
          </div>
        </div>
      )}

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

      <div className="rounded-2xl border border-[var(--color-line)] bg-white p-5">
        <p className="text-xs font-medium uppercase tracking-wide text-[var(--color-charcoal)]/50">
          Send Yourself a Test
        </p>
        <p className="mt-1 text-xs text-[var(--color-charcoal)]/45">
          Doesn&rsquo;t touch the member list — just sends the subject/body above to one address,
          prefixed with [TEST].
        </p>
        <div className="mt-2 flex gap-2">
          <input
            type="email"
            value={testEmail}
            onChange={(e) => setTestEmail(e.target.value)}
            placeholder="you@example.com"
            className="flex-1 rounded-xl border border-[var(--color-line)] px-3 py-2 text-sm text-[var(--color-charcoal)] outline-none focus:border-[var(--color-gold)]"
          />
          <Button
            type="button"
            variant="outline"
            onClick={sendTest}
            disabled={!resendConfigured || isTestPending || !testEmail.trim()}
          >
            {isTestPending ? "Sending…" : "Send Test"}
          </Button>
        </div>
        {testResult && "error" in testResult && (
          <p className="mt-2 text-sm text-[var(--color-burgundy)]">{testResult.error}</p>
        )}
        {testResult && "sent" in testResult && (
          <p className="mt-2 text-sm text-[var(--color-charcoal)]/70">Test sent to {testEmail}.</p>
        )}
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
            This will immediately send to {recipientCount} {recipientCount === 1 ? "person" : "people"}
            . This can&rsquo;t be undone.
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
