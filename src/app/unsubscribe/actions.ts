"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient, isSupabaseConfigured } from "@/lib/supabase/server";

/** Confirms an unsubscribe from admin bulk emails — reached from a public,
 * unauthenticated link in an email's footer, so this runs with the
 * admin/service client rather than a user session (same pattern as
 * logWineryPageView). Deliberately a separate confirm step rather than
 * unsubscribing on the GET that loads the page, since automated link
 * scanners/security proxies pre-fetch links in emails and would otherwise
 * unsubscribe people who never clicked anything. */
export async function confirmUnsubscribeAction(id: string): Promise<{ error: string } | void> {
  if (!isSupabaseConfigured) return { error: "Not configured." };

  const supabase = await createAdminClient();
  const { error } = await supabase
    .from("profiles")
    .update({ email_unsubscribed_at: new Date().toISOString() })
    .eq("id", id);
  if (error) return { error: "Something went wrong — please try again." };

  revalidatePath(`/unsubscribe/${id}`);
}
