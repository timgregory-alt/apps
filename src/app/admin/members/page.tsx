import { getAllMembersAdmin, cityFromZip } from "@/lib/admin";
import { SubscriberToggle } from "@/components/admin/SubscriberToggle";
import { RemoveMemberButton } from "@/components/admin/RemoveMemberButton";
import { formatCheckinDate } from "@/lib/utils";

export default async function AdminMembersPage() {
  const members = await getAllMembersAdmin();

  const bySource = new Map<string, number>();
  for (const m of members) {
    const key = m.signupWineryName ? `${m.signupWineryName}'s QR code` : m.signup_source === "qr" ? "General app QR code" : null;
    if (key) bySource.set(key, (bySource.get(key) ?? 0) + 1);
  }
  const trackedSignups = [...bySource.values()].reduce((sum, n) => sum + n, 0);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-serif-display text-2xl text-[var(--color-charcoal)]">Members</h1>
        <p className="mt-1 text-sm text-[var(--color-charcoal)]/55">
          No billing is wired up yet — Subscriber is a manual flag for testing premium features
          like early access to events.
        </p>
      </div>

      {trackedSignups > 0 && (
        <div className="rounded-2xl border border-[var(--color-line)] bg-white p-5">
          <h2 className="font-serif-display text-lg text-[var(--color-charcoal)]">Where People Signed Up</h2>
          <p className="mt-1 text-xs text-[var(--color-charcoal)]/55">
            Only covers signups since QR attribution was added — older members show no source below,
            not necessarily an organic signup.
          </p>
          <div className="mt-3 flex flex-col gap-1.5">
            {[...bySource.entries()]
              .sort((a, b) => b[1] - a[1])
              .map(([label, count]) => (
                <div key={label} className="flex items-center justify-between text-sm">
                  <span className="text-[var(--color-charcoal)]/70">{label}</span>
                  <span className="text-[var(--color-charcoal)]/50">
                    {count} signup{count === 1 ? "" : "s"}
                  </span>
                </div>
              ))}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2">
        {members.length === 0 && (
          <p className="text-sm text-[var(--color-charcoal)]/50">No members yet.</p>
        )}
        {members.map((m) => {
          const city = cityFromZip(m.zip_code);
          return (
            <div
              key={m.id}
              className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--color-line)] bg-white px-4 py-3.5"
            >
              <div className="min-w-0">
                <p className="truncate font-medium text-[var(--color-charcoal)]">
                  {m.name || "(no name)"}
                </p>
                <p className="truncate text-xs text-[var(--color-charcoal)]/55">
                  {m.email} · Joined {formatCheckinDate(m.created_at)}
                  {city ? ` · ${city}` : ""}
                </p>
                <p
                  className={`mt-0.5 text-xs ${m.agreed_to_terms_at ? "text-[var(--color-charcoal)]/45" : "font-medium text-[var(--color-burgundy)]"}`}
                >
                  {m.agreed_to_terms_at
                    ? `Terms agreed ${formatCheckinDate(m.agreed_to_terms_at)}`
                    : "Terms not agreed"}
                </p>
                {(m.signupWineryName || m.signup_source === "qr") && (
                  <p className="mt-0.5 text-xs text-[var(--color-charcoal)]/45">
                    Signed up via{" "}
                    {m.signupWineryName ? `${m.signupWineryName}'s QR code` : "the general app QR code"}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <SubscriberToggle
                  userId={m.id}
                  initialIsSubscriber={m.is_subscriber}
                  subscriptionStatus={m.subscription_status}
                />
                <RemoveMemberButton userId={m.id} name={m.name || m.email || "this member"} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
