import {
  getAllMembersAdmin,
  getMembersWithoutCheckinAdmin,
  getUpcomingEventsForEmailAdmin,
  getRecentEmailSendsAdmin,
} from "@/lib/admin";
import { isResendConfigured } from "@/lib/email";
import {
  MEMBER_REENGAGEMENT_SUBJECT,
  MEMBER_REENGAGEMENT_HTML,
  NEWSLETTER_SUBJECT,
  buildNewsletterHtml,
} from "@/lib/email-templates";
import { EmailMembersForm } from "@/components/admin/EmailMembersForm";
import { formatCheckinDate } from "@/lib/utils";

const AUDIENCE_LABEL: Record<string, string> = {
  all: "All members",
  no_checkin: "Signed up, never checked in",
  custom: "Picked specific people",
};

export default async function AdminEmailPage() {
  const [allMembers, noCheckinMembers, upcomingEvents, recentSends] = await Promise.all([
    getAllMembersAdmin(),
    getMembersWithoutCheckinAdmin(),
    getUpcomingEventsForEmailAdmin(),
    getRecentEmailSendsAdmin(),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-serif-display text-2xl text-[var(--color-charcoal)]">Email Members</h1>
        <p className="mt-1 text-sm text-[var(--color-charcoal)]/55">
          Sends through Resend as Tennessee Wine Trails &lt;info@winetrailonline.com&gt;. The
          audience is looked up fresh at send time — whoever currently matches, gets it.
        </p>
      </div>

      {!isResendConfigured && (
        <div className="rounded-2xl border border-[var(--color-burgundy)]/30 bg-[var(--color-gold-pale)]/30 px-4 py-3 text-sm text-[var(--color-charcoal)]/70">
          <span className="font-medium text-[var(--color-burgundy)]">RESEND_API_KEY isn&rsquo;t set yet.</span>{" "}
          Add it in Vercel&rsquo;s environment variables before sending.
        </div>
      )}

      <EmailMembersForm
        members={allMembers
          .filter((m) => !!m.email && !m.email_unsubscribed_at)
          .map((m) => ({ id: m.id, name: m.name, email: m.email! }))}
        noCheckinIds={noCheckinMembers
          .filter((m) => !!m.email && !m.email_unsubscribed_at)
          .map((m) => m.id)}
        templates={[
          {
            label: "Newsletter (events + referral)",
            subject: NEWSLETTER_SUBJECT,
            html: buildNewsletterHtml(upcomingEvents),
          },
          {
            label: "Come back (re-engagement)",
            subject: MEMBER_REENGAGEMENT_SUBJECT,
            html: MEMBER_REENGAGEMENT_HTML,
          },
        ]}
        resendConfigured={isResendConfigured}
      />

      {recentSends.length > 0 && (
        <div className="rounded-2xl border border-[var(--color-line)] bg-white p-5">
          <h2 className="font-serif-display text-lg text-[var(--color-charcoal)]">Recent Sends</h2>
          <p className="mt-1 text-xs text-[var(--color-charcoal)]/55">
            Opens are tracked with a 1-pixel image in each recipient&rsquo;s copy, scoped to this
            feature only — some email clients block it, so treat the open rate as a floor, not exact.
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[480px] text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--color-line)] text-xs uppercase tracking-wide text-[var(--color-charcoal)]/50">
                  <th className="py-2 pr-4 font-medium">Subject</th>
                  <th className="py-2 pr-4 font-medium">Audience</th>
                  <th className="py-2 pr-4 font-medium">Sent</th>
                  <th className="py-2 pr-4 font-medium">Recipients</th>
                  <th className="py-2 font-medium">Opened</th>
                </tr>
              </thead>
              <tbody>
                {recentSends.map((s) => (
                  <tr key={s.id} className="border-b border-[var(--color-line)] last:border-0">
                    <td className="py-2 pr-4 text-[var(--color-charcoal)]">{s.subject}</td>
                    <td className="py-2 pr-4 text-[var(--color-charcoal)]/70">
                      {AUDIENCE_LABEL[s.audience] ?? s.audience}
                    </td>
                    <td className="py-2 pr-4 text-[var(--color-charcoal)]/70">{formatCheckinDate(s.sentAt)}</td>
                    <td className="py-2 pr-4 text-[var(--color-charcoal)]/70">{s.recipientCount}</td>
                    <td className="py-2 text-[var(--color-charcoal)]/70">
                      {s.openedCount} (
                      {s.recipientCount > 0 ? Math.round((s.openedCount / s.recipientCount) * 100) : 0}%)
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
