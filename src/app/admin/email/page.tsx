import { getAllMembersAdmin, getMembersWithoutCheckinAdmin, getUpcomingEventsForEmailAdmin } from "@/lib/admin";
import { isResendConfigured } from "@/lib/email";
import {
  MEMBER_REENGAGEMENT_SUBJECT,
  MEMBER_REENGAGEMENT_HTML,
  NEWSLETTER_SUBJECT,
  buildNewsletterHtml,
} from "@/lib/email-templates";
import { EmailMembersForm } from "@/components/admin/EmailMembersForm";

export default async function AdminEmailPage() {
  const [allMembers, noCheckinMembers, upcomingEvents] = await Promise.all([
    getAllMembersAdmin(),
    getMembersWithoutCheckinAdmin(),
    getUpcomingEventsForEmailAdmin(),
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
          .filter((m) => !!m.email)
          .map((m) => ({ id: m.id, name: m.name, email: m.email! }))}
        noCheckinIds={noCheckinMembers.filter((m) => !!m.email).map((m) => m.id)}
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
    </div>
  );
}
