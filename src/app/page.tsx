import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getTrailBySlug, getTrailWineries } from "@/lib/data";
import { DEFAULT_TRAIL_SLUG } from "@/lib/seed-data";
import { TrailLanding } from "@/components/trail/TrailLanding";

/** Keeps the homepage's description accurate as wineries are added or
 * removed, rather than hardcoding a winery count or city list that goes
 * stale the moment the roster changes (as the old static copy did). */
export async function generateMetadata(): Promise<Metadata> {
  const wineries = await getTrailWineries(DEFAULT_TRAIL_SLUG);
  const cities = Array.from(new Set(wineries.map((w) => w.city).filter(Boolean)));
  const where = cities.length > 0 ? cities.join(", ") : "Middle Tennessee";
  const description = `Plan a self-guided wine trail across Middle Tennessee — check in at wineries in ${where}, earn points, and redeem rewards along the way. Free to join.`;
  return {
    title: "Tennessee Wine Trails — Middle Tennessee Wine Trail Guide",
    description,
    openGraph: { description },
    twitter: { description },
    alternates: { canonical: "https://winetrailonline.com" },
  };
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ trail?: string; src?: string }>;
}) {
  const { trail: trailParam, src } = await searchParams;

  // Every other live trail now has its own indexable path (/trails/[slug]) —
  // send old ?trail= links there instead of rendering a duplicate page at
  // this URL. A coming-soon trail falls through and still renders here
  // directly (unlinked and excluded from the sitemap, so this is just
  // preserving old bookmarked links, not a page anyone will discover).
  if (trailParam) {
    const trail = await getTrailBySlug(trailParam);
    if (trail && !trail.coming_soon && trail.slug !== DEFAULT_TRAIL_SLUG) {
      const qs = src ? `?src=${encodeURIComponent(src)}` : "";
      redirect(`/trails/${trail.slug}${qs}`);
    }
  }

  return <TrailLanding trailSlugParam={trailParam} srcParam={src} />;
}
