import type { MetadataRoute } from "next";
import { getAllTrails, getTrailWineries } from "@/lib/data";
import { DEFAULT_TRAIL_SLUG } from "@/lib/seed-data";

const BASE_URL = "https://winetrailonline.com";

// getAllTrails/getTrailWineries go through the cookie-bound Supabase client
// (next/headers' cookies()), which Next.js forbids calling outside a real
// request. Without this, Next tries to pre-render /sitemap.xml once at
// build time — no request exists then, so cookies() throws and the whole
// build fails. Forcing this route dynamic defers the fetch to each actual
// request instead, where cookies() is always valid to call (even if it
// returns none). This didn't surface locally because Supabase isn't
// configured there, so these functions short-circuit before ever touching
// cookies() — it only breaks where Supabase is actually configured, i.e.
// production.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const trails = await getAllTrails();
  const liveTrails = trails.filter((t) => !t.coming_soon);

  const wineryLists = await Promise.all(liveTrails.map((t) => getTrailWineries(t.slug)));
  const wineriesBySlug = new Map(wineryLists.flat().map((w) => [w.slug, w]));

  const entries: MetadataRoute.Sitemap = [
    { url: BASE_URL, changeFrequency: "weekly", priority: 1 },
    { url: `${BASE_URL}/rewards`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${BASE_URL}/vip`, changeFrequency: "monthly", priority: 0.4 },
  ];

  // Non-default trails get their own indexable URL (the default trail's
  // content already lives at the bare homepage above, so adding it again
  // as a ?trail= query would just be a duplicate).
  for (const trail of liveTrails) {
    if (trail.slug === DEFAULT_TRAIL_SLUG) continue;
    entries.push({
      url: `${BASE_URL}/?trail=${encodeURIComponent(trail.slug)}`,
      changeFrequency: "weekly",
      priority: 0.7,
    });
  }

  for (const winery of wineriesBySlug.values()) {
    entries.push({
      url: `${BASE_URL}/winery/${winery.slug}`,
      changeFrequency: "weekly",
      priority: 0.8,
    });
  }

  return entries;
}
