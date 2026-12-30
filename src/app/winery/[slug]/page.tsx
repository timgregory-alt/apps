import { notFound } from "next/navigation";
import { after } from "next/server";
import { headers } from "next/headers";
import type { Metadata } from "next";
import {
  getCurrentUser,
  getProfile,
  getWineriesWithStatus,
  getWineryBySlug,
  getWinesWithTastings,
  getCustomWineTastings,
  getWineryHours,
  getWineryWeeklyHours,
  getPrimaryTrailSlugForWinery,
  getUpcomingEventsForWinery,
  logWineryPageView,
} from "@/lib/data";
import { WineryHero } from "@/components/winery/WineryHero";
import { WineryDescription, WinerySocialRow } from "@/components/winery/WineryInfo";
import { WineryDetailsList } from "@/components/winery/WineryDetailsList";
import { WineryEventsSection } from "@/components/winery/WineryEventsSection";
import { DirectionsButton } from "@/components/winery/DirectionsButton";
import { WineClubSection } from "@/components/wineclub/WineClubSection";
import { CheckInFlow } from "@/components/checkin/CheckInFlow";
import { WineTastingList } from "@/components/tasting/WineTastingList";
import { Button, LinkButton, buttonVariants } from "@/components/ui/Button";
import { GatedExternalLink } from "@/components/ui/GatedExternalLink";
import { SectionEyebrow } from "@/components/ui/Card";
import { Lock, Star, Megaphone } from "lucide-react";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const winery = await getWineryBySlug(slug);
  if (!winery) return { title: "Winery Not Found — Tennessee Wine Trails" };
  // Root layout's title template already appends "— Tennessee Wine Trails"
  // to the <title> tag, so `title` stays just the page-specific part or
  // it'd be duplicated; openGraph/twitter titles aren't templated, so those
  // spell out the brand themselves for a clear share-card.
  const title = `${winery.name} in ${winery.city}, ${winery.state}`;
  const socialTitle = `${winery.name} — Tennessee Wine Trails`;
  return {
    title,
    description: winery.description,
    alternates: { canonical: `https://winetrailonline.com/winery/${winery.slug}` },
    openGraph: { title: socialTitle, description: winery.description },
    twitter: { title: socialTitle, description: winery.description },
  };
}

export default async function WineryDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ src?: string }>;
}) {
  const { slug } = await params;
  const { src } = await searchParams;
  const winery = await getWineryBySlug(slug);
  if (!winery) notFound();

  const user = await getCurrentUser();
  const profile = user ? await getProfile(user.id) : null;
  const isSubscriber = profile?.is_subscriber ?? false;
  // Read here, not inside after() — headers() is a request-bound API Next.js
  // forbids calling once the response may have already started streaming.
  const userAgent = (await headers()).get("user-agent");

  after(() => logWineryPageView(winery.id, user?.id ?? null, src === "qr" ? "qr" : null, userAgent));

  const trailSlug = await getPrimaryTrailSlugForWinery(winery.id);
  const [wineries, allWines, customTastings, hoursSeasons, weeklyHours, upcomingEvents] = await Promise.all([
    getWineriesWithStatus(user?.id ?? null, trailSlug),
    getWinesWithTastings(user?.id ?? null, trailSlug),
    user ? getCustomWineTastings(user.id) : Promise.resolve([]),
    getWineryHours(winery.id),
    getWineryWeeklyHours(winery.id),
    getUpcomingEventsForWinery(winery.id, !!user, isSubscriber),
  ]);
  const wineryWithStatus = wineries.find((w) => w.id === winery.id) ?? {
    ...winery,
    status: "not_visited" as const,
    checkin: null,
  };
  const allWineryWines = allWines.filter((w) => w.winery_id === winery.id);
  const wineryWines = allWineryWines.filter((w) => w.style !== "mead");
  const meadWines = allWineryWines.filter((w) => w.style === "mead");
  const wineryCustomTastings = customTastings.filter((t) => t.winery_id === winery.id);

  const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  // Only built from the structured weekly_hours table, never parsed from the
  // free-text `hours` field — that text varies too much in format to convert
  // reliably, and wrong structured data is worse than omitting it.
  const openingHoursSpecification = weeklyHours
    .filter((h) => !h.is_closed && h.open_time && h.close_time)
    .map((h) => ({
      "@type": "OpeningHoursSpecification",
      dayOfWeek: DAY_NAMES[h.day_of_week],
      opens: h.open_time!.slice(0, 5),
      closes: h.close_time!.slice(0, 5),
    }));

  const structuredData = {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: winery.name,
    description: winery.description,
    url: `https://winetrailonline.com/winery/${winery.slug}`,
    image: winery.hero_image || undefined,
    telephone: winery.phone || undefined,
    address: {
      "@type": "PostalAddress",
      streetAddress: winery.address,
      addressLocality: winery.city,
      addressRegion: winery.state,
      addressCountry: "US",
    },
    geo: {
      "@type": "GeoCoordinates",
      latitude: winery.latitude,
      longitude: winery.longitude,
    },
    ...(openingHoursSpecification.length > 0 && { openingHoursSpecification }),
    sameAs: [winery.website_url, winery.instagram_url].filter(Boolean),
  };

  return (
    <>
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
    />
    <main className="mx-auto flex max-w-md flex-col pb-10">
      <WineryHero winery={wineryWithStatus} />

      <div className="flex flex-col gap-7 px-6 pt-6">
        {winery.status_banner_active && winery.status_banner && (
          <div className="flex items-start gap-2.5 rounded-xl border border-[var(--color-gold)]/40 bg-[var(--color-gold-pale)] px-4 py-3">
            <Megaphone size={16} className="mt-0.5 shrink-0 text-[var(--color-burgundy)]" strokeWidth={2} />
            <p className="text-sm font-medium text-[var(--color-charcoal)]">{winery.status_banner}</p>
          </div>
        )}

        <WineryDescription winery={winery} />

        <WinerySocialRow winery={winery} isLoggedIn={!!user} redirectTo={`/winery/${winery.slug}`} />

        <div className="grid grid-cols-2 gap-2.5">
          <DirectionsButton
            lat={winery.latitude}
            lon={winery.longitude}
            label={winery.name}
            variant="outline"
            fullWidth
            isLoggedIn={!!user}
            wineryId={winery.id}
            redirectTo={`/winery/${winery.slug}`}
          />
          {winery.website_url ? (
            <GatedExternalLink
              href={winery.website_url}
              isLoggedIn={!!user}
              action="visit_website"
              wineryId={winery.id}
              redirectTo={`/winery/${winery.slug}`}
              className={buttonVariants({ variant: "outline", fullWidth: true })}
            >
              Website
            </GatedExternalLink>
          ) : (
            <span />
          )}
        </div>

        {winery.yelp_url && (
          isSubscriber ? (
            <LinkButton href={winery.yelp_url} target="_blank" rel="noopener noreferrer" variant="outline" fullWidth>
              <Star size={16} strokeWidth={2} />
              Review on Yelp
            </LinkButton>
          ) : (
            <div className="flex flex-col items-center gap-1.5">
              <Button variant="outline" fullWidth disabled>
                <Lock size={16} strokeWidth={2} />
                Review on Yelp
              </Button>
              <p className="text-xs text-[var(--color-charcoal)]/45">Subscribers only</p>
            </div>
          )
        )}

        <WineryDetailsList winery={winery} hoursSeasons={hoursSeasons} weeklyHours={weeklyHours} />

        <WineryEventsSection events={upcomingEvents} />

        {!winery.redeems_rewards && (
          <div className="rounded-2xl border border-[var(--color-gold)]/40 bg-[var(--color-gold-pale)]/20 px-4 py-3 text-center">
            <p className="text-sm font-medium text-[var(--color-charcoal)]">Earn Points Only</p>
            <p className="mt-0.5 text-xs text-[var(--color-charcoal)]/60">
              You&rsquo;ll earn trail points for checking in here, but this winery isn&rsquo;t
              redeeming reward codes at this time.
            </p>
          </div>
        )}

        <CheckInFlow winery={wineryWithStatus} allWineries={wineries} isLoggedIn={!!user} />

        <div>
          <SectionEyebrow>Wine Tasting</SectionEyebrow>
          <p className="font-serif-display mt-1 mb-4 text-xl text-[var(--color-charcoal)]">
            Wines Poured Here
          </p>
          <WineTastingList
            initialWines={wineryWines}
            initialCustomTastings={wineryCustomTastings}
            wineryId={winery.id}
            isLoggedIn={!!user}
            isCheckedIn={wineryWithStatus.status !== "not_visited"}
            redirectTo={`/winery/${winery.slug}`}
            showProgress={false}
          />
        </div>

        {meadWines.length > 0 && (
          <div>
            <SectionEyebrow>A Rare Find</SectionEyebrow>
            <p className="font-serif-display mt-1 mb-1 text-xl text-[var(--color-charcoal)]">
              Mead
            </p>
            <p className="mb-4 text-sm text-[var(--color-charcoal)]/55">
              Honey wine — not something you&rsquo;ll find at most Tennessee wineries.
            </p>
            <WineTastingList
              initialWines={meadWines}
              wineryId={winery.id}
              isLoggedIn={!!user}
              isCheckedIn={wineryWithStatus.status !== "not_visited"}
              redirectTo={`/winery/${winery.slug}`}
              showProgress={false}
              allowCustom={false}
            />
          </div>
        )}

        <WineClubSection winery={winery} isLoggedIn={!!user} redirectTo={`/winery/${winery.slug}`} />
      </div>
    </main>
    </>
  );
}
