import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import { getTrailBySlug, getWineriesWithStatus } from "@/lib/data";
import { DEFAULT_TRAIL_SLUG } from "@/lib/seed-data";
import { Card } from "@/components/ui/Card";
import { WineryImage } from "@/components/winery/WineryImage";
import { TrailMap } from "@/components/map/TrailMap";

const CANONICAL_URL = "https://winetrailonline.com/trails/founders";

export async function generateMetadata(): Promise<Metadata> {
  const trail = await getTrailBySlug(DEFAULT_TRAIL_SLUG);
  const description = trail?.description
    ? `${trail.description} Check in at each stop, earn points, and redeem rewards along the way — free to join.`
    : "A self-guided Tennessee wine trail through Middle Tennessee — free to join.";
  return {
    title: `${trail?.name ?? "Founders Wine Trail"} — A Tennessee Wine Trail`,
    description,
    openGraph: { description },
    twitter: { description },
    alternates: { canonical: CANONICAL_URL },
  };
}

export default async function FoundersTrailPage() {
  const trail = await getTrailBySlug(DEFAULT_TRAIL_SLUG);
  const wineries = await getWineriesWithStatus(null, DEFAULT_TRAIL_SLUG);

  const structuredData = {
    "@context": "https://schema.org",
    "@type": "TouristTrip",
    name: trail?.name ?? "Founders Wine Trail",
    description: trail?.description ?? undefined,
    url: CANONICAL_URL,
    itinerary: wineries.map((w) => ({
      "@type": "LocalBusiness",
      name: w.name,
      url: `https://winetrailonline.com/winery/${w.slug}`,
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <main className="mx-auto flex max-w-md flex-col gap-8 pb-10">
        <header className="mx-auto w-full max-w-md px-6 pt-[calc(env(safe-area-inset-top)+1.75rem)] text-center">
          <p className="text-[0.7rem] font-medium uppercase tracking-[0.32em] text-[var(--color-gold)]">
            A Tennessee Wine Trail
          </p>
          <h1 className="font-serif-elegant mt-2 text-[2.5rem] italic leading-[1.05] text-[var(--color-charcoal)]">
            {trail?.name ?? "Founders Wine Trail"}
          </h1>
        </header>

        <div className="px-6">
          <p className="text-sm leading-relaxed text-[var(--color-charcoal)]/70">
            The Founders Wine Trail is a Tennessee wine trail with three stops in southern Middle
            Tennessee: Chapel Hill, Pulaski and Fayetteville. Start at Woodfeather Farm, a working
            family farm turned vineyard that pours estate wines. In Pulaski, Big Creek Winery has
            made more than 30 grape and fruit wines since 2016 and hosts regular live music. Finish
            at Big Creek Winery East, its second tasting room in the heart of Fayetteville. Check in
            at each stop to collect your stamps. Hours vary by winery, and Friday through Sunday is
            the best time to find all three open.
          </p>
        </div>

        <div className="flex flex-col gap-3 px-6">
          <p className="font-serif-elegant text-xl italic text-[var(--color-charcoal)]">
            {wineries.length} Stop{wineries.length === 1 ? "" : "s"} on This Trail
          </p>
          {wineries.map((w) => (
            <Link key={w.id} href={`/winery/${w.slug}`}>
              <Card className="flex items-center gap-4 overflow-hidden p-3">
                <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl">
                  <WineryImage name={w.name} slug={w.slug} src={w.hero_image} rows={false} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-[var(--color-charcoal)]">{w.name}</p>
                  <p className="text-xs text-[var(--color-charcoal)]/55">{w.city}, TN</p>
                </div>
                <ArrowRight size={16} className="shrink-0 text-[var(--color-charcoal)]/30" />
              </Card>
            </Link>
          ))}
        </div>

        {wineries.length > 0 && <TrailMap wineries={wineries} />}

        <div className="px-6">
          <Link
            href="/"
            className="flex items-center justify-center gap-2 text-sm font-medium text-[var(--color-burgundy)] underline underline-offset-2"
          >
            Start this trail in the app
          </Link>
        </div>
      </main>
    </>
  );
}
