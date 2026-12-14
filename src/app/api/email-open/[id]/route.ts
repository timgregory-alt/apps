import { createAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// A 1x1 transparent GIF — the actual tracking "pixel" served back to the
// email client regardless of whether the lookup below succeeds, so a
// tracking hiccup never shows up as a broken image in someone's inbox.
const PIXEL = Buffer.from("R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==", "base64");

const PIXEL_RESPONSE_INIT = {
  headers: {
    "Content-Type": "image/gif",
    "Cache-Control": "no-store, no-cache, must-revalidate",
  },
};

/** Records an "opened" event for one recipient of one admin bulk-email send
 * (see src/app/admin/email/actions.ts) — scoped to just that feature, not
 * Resend's domain-wide open tracking. No auth context exists here (an email
 * client fetches this anonymously), so this uses the admin/service client,
 * same pattern as logWineryPageView/logHomePageView. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const supabase = await createAdminClient();
    const { data } = await supabase
      .from("email_send_recipients")
      .select("opened_at, open_count")
      .eq("id", id)
      .maybeSingle();

    if (data) {
      await supabase
        .from("email_send_recipients")
        .update({
          opened_at: data.opened_at ?? new Date().toISOString(),
          open_count: data.open_count + 1,
        })
        .eq("id", id);
    }
  } catch (err) {
    console.error("email-open tracking failed:", err);
  }

  return new Response(PIXEL, PIXEL_RESPONSE_INIT);
}
