"use server";

import { isCurrentUserAdmin, getAllMembersAdmin, getMembersWithoutCheckinAdmin } from "@/lib/admin";
import { isResendConfigured, sendBulkEmail } from "@/lib/email";

export type EmailAudience = "all" | "no_checkin";

export type SendMemberEmailResult = { error: string } | { sent: number; failed: number };

/** Looks the audience up server-side rather than trusting a client-supplied
 * recipient list — the only inputs that come from the form are which
 * audience and what to send. */
export async function sendMemberEmailAction(
  audience: EmailAudience,
  subject: string,
  html: string
): Promise<SendMemberEmailResult> {
  if (!(await isCurrentUserAdmin())) return { error: "Not authorized" };
  if (!isResendConfigured) return { error: "RESEND_API_KEY isn't configured yet." };
  if (!subject.trim()) return { error: "Subject can't be empty." };
  if (!html.trim()) return { error: "Email body can't be empty." };

  const members = audience === "all" ? await getAllMembersAdmin() : await getMembersWithoutCheckinAdmin();
  const recipients = members.filter((m) => !!m.email).map((m) => ({ email: m.email!, name: m.name }));
  if (recipients.length === 0) return { error: "No members match that audience." };

  const result = await sendBulkEmail({ recipients, subject, html });
  if (result.sent === 0) return { error: result.errors[0] ?? "Send failed for an unknown reason." };
  return { sent: result.sent, failed: result.failed };
}
