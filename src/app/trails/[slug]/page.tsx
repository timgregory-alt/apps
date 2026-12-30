import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { getTrailBySlug, getTrailWineries } from "@/lib/data";
import { DEFAULT_TRAIL_SLUG } from "@/lib/seed-data";
import { TrailLanding } from "@/components/trail/TrailLanding";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const trail = await getTrailBySlug(slug);
  // Invalid, coming-soon, or the default trail all redirect/404 in the page
  // body below — no one ever sees this metadata, so there's nothing useful
  // to return for them.
  if (!trail || trail.coming_soon || trail.slug === DEFAULT_TRAIL_SLUG) return {};

  const wineries = await getTrailWineries(trail.slug);
  const cities = Array.from(new Set(wineries.map((w) => w.city).filter(Boolean)));
  const where = cities.length > 0 ? cities.join(", ") : (trail.region ?? "Tennessee");
  const description = `Plan a self-guided wine trail through ${where} — check in at ${trail.name} wineries, earn points, and redeem rewards along the way. Free to join.`;
  return {
    title: `${trail.name} — Tennessee Wine Trails`,
    description,
    openGraph: { description },
    twitter: { description },
    alternates: { canonical: `https://winetrailonline.com/trails/${trail.slug}` },
  };
}

export default async function TrailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ src?: string }>;
}) {
  const { slug } = await params;
  const { src } = await searchParams;
  const trail = await getTrailBySlug(slug);

  if (!trail || trail.coming_soon) notFound();
  // The default trail's content already lives at the bare homepage — avoid
  // a second indexable copy of the same page.
  if (trail.slug === DEFAULT_TRAIL_SLUG) redirect("/");

  return <TrailLanding trailSlugParam={trail.slug} srcParam={src} />;
}
