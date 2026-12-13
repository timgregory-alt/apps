"use server";

import { isCurrentUserAdmin, getAllMembersAdmin, getMembersWithoutCheckinAdmin } from "@/lib/admin";
import { isResendConfigured, sendBulkEmail } from "@/lib/email";

export type EmailAudience = "all" | "no_checkin" | "custom";

export type SendMemberEmailResult = { error: string } | { sent: number; failed: number };

/** Looks the audience up server-side rather than trusting a client-supplied
 * recipient list. For "custom", the client only ever supplies which
 * existing member IDs were checked — their actual email/name still comes
 * from a fresh DB lookup here, never from whatever the client claims an
 * address is. */
export async function sendMemberEmailAction(
  audience: EmailAudience,
  subject: string,
  html: string,
  selectedIds?: string[]
): Promise<SendMemberEmailResult> {
  if (!(await isCurrentUserAdmin())) return { error: "Not authorized" };
  if (!isResendConfigured) return { error: "RESEND_API_KEY isn't configured yet." };
  if (!subject.trim()) return { error: "Subject can't be empty." };
  if (!html.trim()) return { error: "Email body can't be empty." };

  let members;
  if (audience === "custom") {
    const idSet = new Set(selectedIds ?? []);
    members = (await getAllMembersAdmin()).filter((m) => idSet.has(m.id));
  } else {
    members = audience === "all" ? await getAllMembersAdmin() : await getMembersWithoutCheckinAdmin();
  }
  const recipients = members.filter((m) => !!m.email).map((m) => ({ email: m.email!, name: m.name }));
  if (recipients.length === 0) return { error: "No members match that audience." };

  const result = await sendBulkEmail({ recipients, subject, html });
  if (result.sent === 0) return { error: result.errors[0] ?? "Send failed for an unknown reason." };
  return { sent: result.sent, failed: result.failed };
}

/** Sends a one-off test to whatever address is typed in, completely outside
 * the member list — needed because an admin's own account is deliberately
 * excluded from "members" (see getAllMembersAdmin), so there'd otherwise be
 * no way to send yourself a preview. */
export async function sendTestEmailAction(
  email: string,
  subject: string,
  html: string
): Promise<SendMemberEmailResult> {
  if (!(await isCurrentUserAdmin())) return { error: "Not authorized" };
  if (!isResendConfigured) return { error: "RESEND_API_KEY isn't configured yet." };
  const trimmed = email.trim();
  if (!trimmed || !trimmed.includes("@")) return { error: "Enter a valid email address." };
  if (!subject.trim()) return { error: "Subject can't be empty." };
  if (!html.trim()) return { error: "Email body can't be empty." };

  const result = await sendBulkEmail({
    recipients: [{ email: trimmed, name: "there" }],
    subject: `[TEST] ${subject}`,
    html,
  });
  if (result.sent === 0) return { error: result.errors[0] ?? "Send failed for an unknown reason." };
  return { sent: result.sent, failed: result.failed };
}
