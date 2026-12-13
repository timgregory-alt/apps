import Link from "next/link";
import { CalendarDays, Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import type { LockableWineryEvent } from "@/lib/types";

const MONTH_ABBR = [
  "JAN",
  "FEB",
  "MAR",
  "APR",
  "MAY",
  "JUN",
  "JUL",
  "AUG",
  "SEP",
  "OCT",
  "NOV",
  "DEC",
];

/** Parsed from string parts, not `new Date(...)`, so a plain YYYY-MM-DD date
 * never shifts a day backward in negative-UTC timezones. */
function formatEventDateParts(isoDate: string): { month: string; day: number } {
  const [, month, day] = isoDate.split("-").map(Number);
  return { month: MONTH_ABBR[month - 1], day };
}

export function WineryEventsSection({
  events,
}: {
  events: LockableWineryEvent[];
}) {
  return (
    <div>
      <p className="font-serif-elegant flex items-center gap-2 text-xl italic text-[var(--color-charcoal)]">
        <CalendarDays size={18} className="text-[var(--color-gold)]" />
        Upcoming Events
      </p>

      {events.length === 0 ? (
        <p className="mt-3 text-sm text-[var(--color-charcoal)]/50">
          Nothing scheduled yet — check back soon.
        </p>
      ) : (
        <ul className="mt-3 flex flex-col divide-y divide-[var(--color-line)] rounded-2xl border border-[var(--color-line)] bg-white px-4">
          {events.map((event) => {
            const { month, day } = formatEventDateParts(event.event_date);
            const dateBadge = (
              <div
                className={cn(
                  "flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl",
                  event.locked
                    ? "bg-black/5 text-[var(--color-charcoal)]/40"
                    : "bg-[var(--color-gold-pale)]/40 text-[var(--color-burgundy)]",
                )}
              >
                <span className="text-[0.6rem] font-semibold tracking-wide">
                  {month}
                </span>
                <span className="font-serif-display text-lg leading-none">
                  {day}
                </span>
              </div>
            );

            if (event.locked) {
              const href =
                event.lockReason === "signin"
                  ? "/login?redirectTo=/"
                  : "/profile#premium";
              const label =
                event.lockReason === "signin"
                  ? "Sign in to see"
                  : "Subscribers only";
              return (
                <li key={event.id}>
                  <Link href={href} className="flex items-center gap-3 py-3">
                    {dateBadge}
                    <div className="flex min-w-0 items-center gap-1.5 text-[var(--color-charcoal)]/45">
                      <Lock size={13} strokeWidth={2} />
                      <span className="truncate text-sm">{label}</span>
                    </div>
                  </Link>
                </li>
              );
            }

            const content = (
              <>
                {dateBadge}
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[var(--color-charcoal)]">
                    {event.title}
                  </p>
                  {event.event_time && (
                    <p className="truncate text-xs text-[var(--color-charcoal)]/55">
                      {event.event_time}
                    </p>
                  )}
                  {event.description && (
                    <p className="mt-0.5 text-xs text-[var(--color-charcoal)]/55">
                      {event.description}
                    </p>
                  )}
                </div>
              </>
            );

            return (
              <li key={event.id}>
                {event.source_url ? (
                  <a
                    href={event.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-3 py-3"
                  >
                    {content}
                  </a>
                ) : (
                  <div className="flex items-center gap-3 py-3">{content}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
