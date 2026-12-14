import { createAdminClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { AuthShell } from "@/components/auth/AuthShell";
import { UnsubscribeConfirmButton } from "@/components/auth/UnsubscribeConfirmButton";

export default async function UnsubscribePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  let name: string | null = null;
  let alreadyUnsubscribed = false;
  let notFound = false;

  if (!isSupabaseConfigured) {
    notFound = true;
  } else {
    const supabase = await createAdminClient();
    const { data } = await supabase
      .from("profiles")
      .select("name, email_unsubscribed_at")
      .eq("id", id)
      .maybeSingle();
    if (!data) {
      notFound = true;
    } else {
      name = data.name;
      alreadyUnsubscribed = !!data.email_unsubscribed_at;
    }
  }

  return (
    <AuthShell eyebrow="Email Preferences" title="Unsubscribe">
      {notFound ? (
        <p className="text-center text-sm text-[var(--color-charcoal)]/70">
          We couldn&rsquo;t find that account — this link may be out of date.
        </p>
      ) : alreadyUnsubscribed ? (
        <p className="text-center text-sm text-[var(--color-charcoal)]/70">
          You&rsquo;re already unsubscribed from these emails.
        </p>
      ) : (
        <div className="flex flex-col items-center gap-4 text-center">
          <p className="text-sm text-[var(--color-charcoal)]/70">
            {name ? `${name}, are` : "Are"} you sure you want to stop getting emails like this one from
            Tennessee Wine Trails? You&rsquo;ll still be able to use the app and earn rewards as normal.
          </p>
          <UnsubscribeConfirmButton id={id} />
        </div>
      )}
    </AuthShell>
  );
}
