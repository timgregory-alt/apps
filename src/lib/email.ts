import { Resend } from "resend";

export const isResendConfigured = !!process.env.RESEND_API_KEY;

const DEFAULT_FROM = "Tennessee Wine Trails <info@winetrailonline.com>";

export interface EmailRecipient {
  email: string;
  /** Used to fill {{name}} in the template — falls back to "there" when a
   * member never gave a name. */
  name: string | null;
  /** When set, a 1x1 tracking-pixel image pointing at
   * /api/email-open/<trackingId> is appended to this recipient's own copy
   * of the email — lets the admin Email tab show an open count per send,
   * scoped to just this feature (not Resend's domain-wide tracking, which
   * would also tag Supabase's password-reset emails). Omit for test sends,
   * where open tracking isn't worth the bookkeeping. */
  trackingId?: string;
  /** The member's profile id, used to fill {{unsubscribe_url}} with a link
   * that's specific to them (/unsubscribe/<id>). Omit for test sends —
   * those get a generic link instead, since there's no real member record
   * to unsubscribe. */
  id?: string;
}

export interface SendBulkEmailResult {
  sent: number;
  failed: number;
  errors: string[];
}

/** Sends one email per recipient (same subject/HTML, {{name}} substituted
 * per-person) via Resend's batch API, which caps at 100 emails per call —
 * larger lists are chunked automatically. Throws if Resend isn't
 * configured; callers should check isResendConfigured first. */
export async function sendBulkEmail({
  recipients,
  subject,
  html,
  from = DEFAULT_FROM,
}: {
  recipients: EmailRecipient[];
  subject: string;
  html: string;
  from?: string;
}): Promise<SendBulkEmailResult> {
  if (!isResendConfigured) throw new Error("RESEND_API_KEY is not configured");
  const resend = new Resend(process.env.RESEND_API_KEY);

  const BATCH_SIZE = 100;
  let sent = 0;
  let failed = 0;
  const errors: string[] = [];

  for (let i = 0; i < recipients.length; i += BATCH_SIZE) {
    const chunk = recipients.slice(i, i + BATCH_SIZE);
    const payload = chunk.map((r) => {
      let personalized = html
        .replaceAll("{{name}}", r.name?.trim() || "there")
        .replaceAll(
          "{{unsubscribe_url}}",
          r.id ? `https://winetrailonline.com/unsubscribe/${r.id}` : "https://winetrailonline.com"
        );
      if (r.trackingId) {
        const pixel = `<img src="https://winetrailonline.com/api/email-open/${r.trackingId}" width="1" height="1" alt="" style="display:none;border:0;" />`;
        personalized = personalized.includes("</body>")
          ? personalized.replace("</body>", `${pixel}</body>`)
          : `${personalized}${pixel}`;
      }
      return { from, to: r.email, subject, html: personalized };
    });

    try {
      const { data, error } = await resend.batch.send(payload);
      if (error) {
        failed += chunk.length;
        errors.push(error.message);
      } else {
        sent += data?.data.length ?? chunk.length;
      }
    } catch (err) {
      failed += chunk.length;
      errors.push(err instanceof Error ? err.message : "Unknown error sending batch");
    }
  }

  return { sent, failed, errors };
}
