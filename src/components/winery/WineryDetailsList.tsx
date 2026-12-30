import { ChevronDown, MapPin, Phone } from "lucide-react";
import { WineryHoursRow } from "@/components/winery/WineryHoursRow";
import type { Winery, WineryHours, WineryWeeklyHours } from "@/lib/types";

/** A native <details> disclosure instead of a useState-driven client
 * component — the address/hours/phone markup is always present in the
 * server-rendered HTML this way (just visually collapsed), so it's there
 * for a crawler that doesn't simulate a tap, not only after hydration. */
export function WineryDetailsList({
  winery,
  hoursSeasons = [],
  weeklyHours = [],
}: {
  winery: Winery;
  hoursSeasons?: WineryHours[];
  weeklyHours?: WineryWeeklyHours[];
}) {
  return (
    <details open className="group overflow-hidden rounded-2xl border border-[var(--color-line)] bg-white/60">
      <summary className="flex w-full cursor-pointer list-none items-center justify-between gap-2 px-4 py-3.5 marker:content-none [&::-webkit-details-marker]:hidden">
        <span className="text-xs font-medium uppercase tracking-[0.2em] text-[var(--color-charcoal)]/45">
          Winery Info
        </span>
        <ChevronDown
          size={15}
          strokeWidth={2.5}
          className="shrink-0 text-[var(--color-charcoal)]/45 transition-transform group-open:rotate-180"
        />
      </summary>

      <dl className="flex flex-col divide-y divide-[var(--color-line)] border-t border-[var(--color-line)]">
        <Row icon={MapPin} label="Address" value={winery.address} />
        <WineryHoursRow fallbackHours={winery.hours} seasons={hoursSeasons} weeklyHours={weeklyHours} />
        {winery.phone && <Row icon={Phone} label="Phone" value={winery.phone} />}
      </dl>
    </details>
  );
}

function Row({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof MapPin;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-3 px-4 py-3.5">
      <Icon size={17} strokeWidth={1.75} className="mt-0.5 shrink-0 text-[var(--color-gold)]" />
      <div className="min-w-0">
        <dt className="text-[0.68rem] font-medium uppercase tracking-[0.14em] text-[var(--color-charcoal)]/45">
          {label}
        </dt>
        <dd className="mt-0.5 text-sm text-[var(--color-charcoal)]/85">{value}</dd>
      </div>
    </div>
  );
}
