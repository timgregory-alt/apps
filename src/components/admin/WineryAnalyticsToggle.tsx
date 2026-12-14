"use client";

import { useState, useTransition } from "react";
import { setWineryAnalyticsSubscribedAction } from "@/app/admin/wineries/actions";
import { cn } from "@/lib/utils";

/** Manual override for a winery's Winery Analytics access — same pattern
 * as the Members page's Subscriber toggle, for comping a winery or testing
 * the paid portal dashboard without going through Stripe. A real
 * subscription still syncs this independently via the Stripe webhook. */
export function WineryAnalyticsToggle({
  wineryId,
  initialSubscribed,
}: {
  wineryId: string;
  initialSubscribed: boolean;
}) {
  const [subscribed, setSubscribed] = useState(initialSubscribed);
  const [pending, startTransition] = useTransition();

  function toggle() {
    const next = !subscribed;
    setSubscribed(next);
    startTransition(async () => {
      const result = await setWineryAnalyticsSubscribedAction(wineryId, next);
      if (result?.error) setSubscribed(!next);
    });
  }

  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--color-line)] bg-white px-5 py-3.5">
      <div>
        <p className="text-sm font-medium text-[var(--color-charcoal)]">Winery Analytics</p>
        <p className="mt-0.5 text-xs text-[var(--color-charcoal)]/55">
          Unlocks the paid analytics dashboard, guest list, and CSV exports in this winery&rsquo;s portal.
        </p>
      </div>
      <button
        type="button"
        onClick={toggle}
        disabled={pending}
        className={cn(
          "shrink-0 rounded-full px-3 py-1 text-xs font-medium transition-colors disabled:opacity-50",
          subscribed
            ? "bg-[var(--color-gold-pale)] text-[var(--color-burgundy-deep)]"
            : "bg-black/5 text-[var(--color-charcoal)]/55 hover:bg-black/10"
        )}
      >
        {subscribed ? "Unlocked" : "Locked"}
      </button>
    </div>
  );
}
