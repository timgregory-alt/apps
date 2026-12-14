import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCheckinDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** Age in whole years from an ISO date (YYYY-MM-DD), computed by string parts
 * to avoid UTC/local timezone shifting a birthdate by a day. */
export function calculateAge(birthDateIso: string, today: Date = new Date()): number {
  const [year, month, day] = birthDateIso.split("-").map(Number);
  let age = today.getFullYear() - year;
  const hadBirthdayThisYear =
    today.getMonth() + 1 > month || (today.getMonth() + 1 === month && today.getDate() >= day);
  if (!hadBirthdayThisYear) age--;
  return age;
}

/** Age brackets for guest demographics — kept in this fixed display order
 * everywhere they're shown (admin dashboard, winery portal), and mirrored
 * in the winery_age_group_stats() SQL function's bucketing so both sides
 * report the same groups. */
export const AGE_GROUPS = ["21-24", "25-34", "35-44", "45-54", "55-64", "65+"] as const;
export type AgeGroup = (typeof AGE_GROUPS)[number];

export function ageGroupFor(age: number): AgeGroup {
  if (age < 25) return "21-24";
  if (age < 35) return "25-34";
  if (age < 45) return "35-44";
  if (age < 55) return "45-54";
  if (age < 65) return "55-64";
  return "65+";
}

const NEW_WINE_WINDOW_DAYS = 30;

/** True for the first 30 days after a wine's created_at — used for the "New" badge. */
export function isRecentlyAdded(iso: string): boolean {
  const ageMs = Date.now() - new Date(iso).getTime();
  return ageMs >= 0 && ageMs < NEW_WINE_WINDOW_DAYS * 24 * 60 * 60 * 1000;
}

/** Carries the current page's `?src=` tag (e.g. "qr") into a `redirectTo`
 * path being built for /login — otherwise a signed-out guest who scanned a
 * QR code loses that context the moment they're sent to sign in, and it
 * never makes it to signup attribution. No-op when there's no `src` tag.
 * Reads window.location directly (rather than the useSearchParams hook) so
 * callers can use it from an event handler without needing a Suspense
 * boundary just for this. */
export function withCurrentSrc(path: string): string {
  if (typeof window === "undefined") return path;
  const src = new URLSearchParams(window.location.search).get("src");
  if (!src) return path;
  const sep = path.includes("?") ? "&" : "?";
  return `${path}${sep}src=${encodeURIComponent(src)}`;
}

/** Pulls a signup-attribution signal back out of a `redirectTo` path once
 * it reaches the signup form — the `?src=` tag, and the winery slug if the
 * path was a winery page (`/winery/<slug>...`). Either can be null. */
export function parseSignupAttribution(redirectTo: string): {
  source: string | null;
  winerySlug: string | null;
} {
  let source: string | null = null;
  let winerySlug: string | null = null;
  try {
    const url = new URL(redirectTo, "http://placeholder.local");
    source = url.searchParams.get("src");
    const match = url.pathname.match(/^\/winery\/([^/]+)/);
    winerySlug = match ? match[1] : null;
  } catch {
    // Malformed redirectTo — treat as no attribution rather than throwing.
  }
  return { source, winerySlug };
}
