import "server-only";
import { createClient, createAdminClient, isSupabaseConfigured } from "@/lib/supabase/server";
import {
  DEFAULT_TRAIL_SLUG,
  SOUTH_NASHVILLE_TRAIL,
  PLACEHOLDER_TRAILS,
  SEED_WINERIES,
  SEED_WINES,
  SEED_WINERY_HOURS,
  SEED_REWARD_TIERS,
  SEED_WINERY_EVENTS,
} from "@/lib/seed-data";
import type {
  AppRating,
  Checkin,
  CheckinStatus,
  CustomWineTasting,
  Profile,
  RewardRedemption,
  RewardTier,
  Trail,
  TrackedLink,
  Wine,
  WineTasting,
  WineWithTasting,
  Winery,
  WineryEvent,
  LockableWineryEvent,
  WineryEventGroup,
  WineryHours,
  WineryWeeklyHours,
  WineryWithStatus,
} from "@/lib/types";

/** All trails a guest can browse on the Explore page, real ones first. */
export async function getAllTrails(): Promise<Trail[]> {
  if (!isSupabaseConfigured) return [SOUTH_NASHVILLE_TRAIL, ...PLACEHOLDER_TRAILS];
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("trails")
      .select("*")
      .eq("active", true)
      .order("sort_order", { ascending: true });
    if (error || !data) throw error;
    return data as Trail[];
  } catch {
    return [SOUTH_NASHVILLE_TRAIL, ...PLACEHOLDER_TRAILS];
  }
}

export async function getTrailBySlug(slug: string): Promise<Trail | null> {
  if (!isSupabaseConfigured) {
    return [SOUTH_NASHVILLE_TRAIL, ...PLACEHOLDER_TRAILS].find((t) => t.slug === slug) ?? null;
  }
  try {
    const supabase = await createClient();
    const { data } = await supabase.from("trails").select("*").eq("slug", slug).maybeSingle();
    return (data as Trail) ?? null;
  } catch {
    return null;
  }
}

/** All active wineries on the given trail, ordered for display. A trail
 * with no wineries mapped yet (a "coming soon" placeholder) returns []. */
export async function getTrailWineries(trailSlug: string = DEFAULT_TRAIL_SLUG): Promise<Winery[]> {
  if (!isSupabaseConfigured) {
    return trailSlug === DEFAULT_TRAIL_SLUG
      ? [...SEED_WINERIES].sort((a, b) => a.sort_order - b.sort_order)
      : [];
  }

  try {
    const supabase = await createClient();
    const { data: trail } = await supabase
      .from("trails")
      .select("id, coming_soon")
      .eq("slug", trailSlug)
      .maybeSingle();

    if (!trail) return trailSlug === DEFAULT_TRAIL_SLUG
      ? [...SEED_WINERIES].sort((a, b) => a.sort_order - b.sort_order)
      : [];

    // Marked "coming soon" even though it already has wineries mapped —
    // keep the real trail_wineries rows untouched (so it can be switched
    // back on later) but don't surface them to guests yet.
    if (trail.coming_soon) return [];

    const { data, error } = await supabase
      .from("trail_wineries")
      .select("display_order, wineries(*)")
      .eq("trail_id", trail.id)
      .order("display_order", { ascending: true });

    if (error || !data) throw error;

    return data
      .map((row) => row.wineries as unknown as Winery)
      .filter((w): w is Winery => !!w && w.active);
  } catch {
    return trailSlug === DEFAULT_TRAIL_SLUG
      ? [...SEED_WINERIES].sort((a, b) => a.sort_order - b.sort_order)
      : [];
  }
}

/** Which trail to use for a winery's own detail page — it needs *a* trail
 * slug to resolve check-in status and its wine list correctly (both are
 * trail-scoped queries), but a page reached directly via /winery/[slug]
 * doesn't already know which trail context the visitor came from. A winery
 * can belong to more than one trail (e.g. Woodfeather and Picker's Creek
 * are on both the Founding Trail and the Backroads trail), so this prefers the
 * Founding Trail when the winery is on it — keeping existing behavior
 * unchanged there — and otherwise falls back to whichever trail it's
 * actually on, so wineries exclusive to a newer trail (e.g. Big Creek)
 * don't silently fall through to a trail they were never part of. */
export async function getPrimaryTrailSlugForWinery(wineryId: string): Promise<string> {
  if (!isSupabaseConfigured) return DEFAULT_TRAIL_SLUG;
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from("trail_wineries")
      .select("trails(slug)")
      .eq("winery_id", wineryId);
    const slugs = (data ?? [])
      .map((row) => (row as unknown as { trails: { slug: string } | null }).trails?.slug)
      .filter((slug): slug is string => !!slug);
    if (slugs.length === 0) return DEFAULT_TRAIL_SLUG;
    return slugs.includes(DEFAULT_TRAIL_SLUG) ? DEFAULT_TRAIL_SLUG : slugs[0];
  } catch {
    return DEFAULT_TRAIL_SLUG;
  }
}

/** Best-effort page-view ping for a winery's detail page — the only signal
 * that lets conversion rates (e.g. wine club click-through) be computed
 * against how many people actually saw the page, not just how many acted.
 * Called via next/server's after() so it never adds latency to the page
 * response; failures are swallowed since this is analytics, not a feature
 * a visitor should ever see break. */
export async function logWineryPageView(
  wineryId: string,
  userId: string | null,
  source: string | null = null,
  userAgent: string | null = null
): Promise<void> {
  if (!isSupabaseConfigured) return;
  try {
    // The admin client is used (not the cookie-bound createClient()) because
    // this runs inside after(), and Next.js forbids calling cookies() there —
    // the regular client reads cookies() internally to resolve the request's
    // session, which silently threw and dropped every page-view ping.
    const supabase = await createAdminClient();
    const { error } = await supabase
      .from("winery_page_views")
      .insert({ winery_id: wineryId, user_id: userId, source, user_agent: userAgent });
    if (error) console.error("logWineryPageView insert failed:", error.message);
  } catch (err) {
    console.error("logWineryPageView threw:", err);
  }
}

/** Best-effort ping for every homepage visit — source is null for ordinary/
 * organic traffic, or whatever tag (e.g. "qr") a QR code or tracked link
 * appended, letting the admin dashboard see both total homepage traffic and
 * how much of it came from marketing collateral specifically. */
export async function logHomePageView(
  source: string | null,
  userId: string | null,
  userAgent: string | null = null,
  country: string | null = null,
  city: string | null = null
): Promise<void> {
  if (!isSupabaseConfigured) return;
  try {
    // See logWineryPageView — the admin client avoids cookies(), which
    // Next.js forbids calling inside after().
    const supabase = await createAdminClient();
    const { error } = await supabase
      .from("home_page_views")
      .insert({ user_id: userId, source, user_agent: userAgent, country, city });
    if (error) console.error("logHomePageView insert failed:", error.message);
  } catch (err) {
    console.error("logHomePageView threw:", err);
  }
}

/** Looks up a tracked redirect link by its slug — public/anonymous-readable,
 * used by the /t/[slug] redirect route to resolve where to send the
 * visitor. Returns null for an unknown slug (the route falls back to the
 * homepage rather than erroring). */
export async function getTrackedLinkBySlug(slug: string): Promise<TrackedLink | null> {
  if (!isSupabaseConfigured) return null;
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.from("tracked_links").select("*").eq("slug", slug).maybeSingle();
    if (error || !data) throw error;
    return data as TrackedLink;
  } catch {
    return null;
  }
}

/** Best-effort ping for a click on a tracked redirect link — see
 * logWineryPageView for why this uses the admin client inside after(). */
export async function logLinkClick(linkId: string, userId: string | null): Promise<void> {
  if (!isSupabaseConfigured) return;
  try {
    const supabase = await createAdminClient();
    const { error } = await supabase.from("link_clicks").insert({ link_id: linkId, user_id: userId });
    if (error) console.error("logLinkClick insert failed:", error.message);
  } catch (err) {
    console.error("logLinkClick threw:", err);
  }
}

export async function getWineryBySlug(slug: string): Promise<Winery | null> {
  if (!isSupabaseConfigured) {
    return SEED_WINERIES.find((w) => w.slug === slug) ?? null;
  }
  try {
    const supabase = await createClient();
    const { data } = await supabase.from("wineries").select("*").eq("slug", slug).single();
    return (data as Winery) ?? null;
  } catch {
    return SEED_WINERIES.find((w) => w.slug === slug) ?? null;
  }
}

export async function getWineryHours(wineryId: string): Promise<WineryHours[]> {
  if (!isSupabaseConfigured) {
    return SEED_WINERY_HOURS.filter((h) => h.winery_id === wineryId).sort(
      (a, b) => a.sort_order - b.sort_order
    );
  }
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("winery_hours")
      .select("*")
      .eq("winery_id", wineryId)
      .order("sort_order", { ascending: true });
    if (error || !data) throw error;
    return data as WineryHours[];
  } catch {
    return SEED_WINERY_HOURS.filter((h) => h.winery_id === wineryId).sort(
      (a, b) => a.sort_order - b.sort_order
    );
  }
}

/** A winery's structured per-day hours, if it's filled any out — public,
 * guest-facing. No seed fallback: a demo/no-Supabase run just shows the
 * plain `hours` text field instead, same as a winery that hasn't set this
 * up yet. */
export async function getWineryWeeklyHours(wineryId: string): Promise<WineryWeeklyHours[]> {
  if (!isSupabaseConfigured) return [];
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("winery_weekly_hours")
      .select("*")
      .eq("winery_id", wineryId)
      .order("day_of_week", { ascending: true });
    if (error || !data) throw error;
    return data as WineryWeeklyHours[];
  } catch {
    return [];
  }
}

export async function getCurrentUser() {
  if (!isSupabaseConfigured) return null;
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    return user;
  } catch {
    return null;
  }
}

export async function getProfile(userId: string): Promise<Profile | null> {
  if (!isSupabaseConfigured) return null;
  try {
    const supabase = await createClient();
    const { data } = await supabase.from("profiles").select("*").eq("id", userId).single();
    return (data as Profile) ?? null;
  } catch {
    return null;
  }
}

/** Count of people the current session's user referred who've actually
 * visited (their first check-in) — computed server-side via a SECURITY
 * DEFINER function keyed off auth.uid(), so we never need a broad RLS
 * policy exposing other guests' full profile rows. */
export async function getQualifyingReferralCount(): Promise<number> {
  if (!isSupabaseConfigured) return 0;
  try {
    const supabase = await createClient();
    const { data } = await supabase.rpc("count_qualifying_referrals");
    return typeof data === "number" ? data : 0;
  } catch {
    return 0;
  }
}

/** Every check-in the guest has ever made, most recent first — a guest can
 * now check in at the same winery more than once (one per 24 hours), so
 * this is no longer capped to one row per winery. */
export async function getUserCheckins(userId: string): Promise<Checkin[]> {
  if (!isSupabaseConfigured) return [];
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from("checkins")
      .select("*")
      .eq("user_id", userId)
      .order("checkin_date", { ascending: false });
    return (data as Checkin[]) ?? [];
  } catch {
    return [];
  }
}

function statusFor(checkin: Checkin | undefined, allComplete: boolean): CheckinStatus {
  if (!checkin) return "not_visited";
  return allComplete ? "completed" : "visited";
}

/** Merges trail wineries with the current user's check-in state. */
export async function getWineriesWithStatus(
  userId: string | null,
  trailSlug: string = DEFAULT_TRAIL_SLUG
): Promise<WineryWithStatus[]> {
  const wineries = await getTrailWineries(trailSlug);
  if (!userId) {
    return wineries.map((w) => ({ ...w, status: "not_visited" as const, checkin: null }));
  }

  const checkins = await getUserCheckins(userId);
  const allComplete = wineries.every((w) => checkins.some((c) => c.winery_id === w.id));

  return wineries.map((w) => {
    const checkin = checkins.find((c) => c.winery_id === w.id);
    return {
      ...w,
      status: statusFor(checkin, allComplete),
      checkin: checkin ?? null,
    };
  });
}

export async function getCustomWineTastings(userId: string): Promise<CustomWineTasting[]> {
  if (!isSupabaseConfigured) return [];
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from("custom_wine_tastings")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: true });
    return (data as CustomWineTasting[]) ?? [];
  } catch {
    return [];
  }
}

export async function getTrailCompletions(userId: string) {
  if (!isSupabaseConfigured) return [];
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from("trail_completions")
      .select("*")
      .eq("user_id", userId)
      .order("completed_at", { ascending: true });
    return data ?? [];
  } catch {
    return [];
  }
}

/** All active wines across the trail's wineries, ordered for display. */
export async function getAllWines(): Promise<Wine[]> {
  if (!isSupabaseConfigured) {
    return [...SEED_WINES].sort((a, b) => a.sort_order - b.sort_order);
  }
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("wines")
      .select("*")
      .eq("active", true)
      .order("sort_order", { ascending: true });
    if (error || !data) throw error;
    return data as Wine[];
  } catch {
    return [...SEED_WINES].sort((a, b) => a.sort_order - b.sort_order);
  }
}

export async function getUserWineTastings(userId: string): Promise<WineTasting[]> {
  if (!isSupabaseConfigured) return [];
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from("wine_tastings")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: true });
    return (data as WineTasting[]) ?? [];
  } catch {
    return [];
  }
}

/** Every tasting-flight wine merged with its winery and the current user's rating, if any. */
export async function getWinesWithTastings(
  userId: string | null,
  trailSlug: string = DEFAULT_TRAIL_SLUG
): Promise<WineWithTasting[]> {
  const [wines, wineries] = await Promise.all([getAllWines(), getTrailWineries(trailSlug)]);
  const wineryById = new Map(wineries.map((w) => [w.id, w]));
  const tastings = userId ? await getUserWineTastings(userId) : [];
  const tastingByWineId = new Map(tastings.map((t) => [t.wine_id, t]));

  return wines
    .map((wine) => {
      const winery = wineryById.get(wine.winery_id);
      if (!winery) return null;
      return {
        ...wine,
        winery,
        tasting: tastingByWineId.get(wine.id) ?? null,
      };
    })
    .filter((w): w is WineWithTasting => !!w);
}

export async function getTrailCompletion(userId: string, trailId: string) {
  if (!isSupabaseConfigured) return null;
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from("trail_completions")
      .select("*")
      .eq("user_id", userId)
      .eq("trail_id", trailId)
      .maybeSingle();
    return data;
  } catch {
    return null;
  }
}

/** All active reward tiers, ordered for display. */
export async function getActiveRewardTiers(): Promise<RewardTier[]> {
  if (!isSupabaseConfigured) {
    return SEED_REWARD_TIERS.filter((t) => t.active).sort((a, b) => a.sort_order - b.sort_order);
  }
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("reward_tiers")
      .select("*")
      .eq("active", true)
      .order("sort_order", { ascending: true });
    if (error || !data) throw error;
    return data as RewardTier[];
  } catch {
    return SEED_REWARD_TIERS.filter((t) => t.active).sort((a, b) => a.sort_order - b.sort_order);
  }
}

export async function getUserRewardRedemptions(userId: string): Promise<RewardRedemption[]> {
  if (!isSupabaseConfigured) return [];
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from("reward_redemptions")
      .select("*")
      .eq("user_id", userId)
      .order("issued_at", { ascending: true });
    return (data as RewardRedemption[]) ?? [];
  } catch {
    return [];
  }
}

/** A guest can submit more than one rating over time, so this returns just
 * their most recent one — used to give the Profile page's rating widget a
 * starting point, not as "the" rating. */
export async function getUserAppRating(userId: string): Promise<AppRating | null> {
  if (!isSupabaseConfigured) return null;
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from("app_ratings")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    return (data as AppRating) ?? null;
  } catch {
    return null;
  }
}

async function getAllWineryEvents(): Promise<WineryEvent[]> {
  if (!isSupabaseConfigured) return SEED_WINERY_EVENTS;
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.from("winery_events").select("*");
    if (error || !data) throw error;
    return data as WineryEvent[];
  } catch {
    return SEED_WINERY_EVENTS;
  }
}

/** VIP events stay subscriber-only for this long after being added — that's
 * the "early access" a Premium membership buys — before opening up to
 * everyone. */
const VIP_EARLY_ACCESS_HOURS = 240;

/** A signed-out guest sees that an event exists but not its details, same
 * teased treatment as a VIP-only event in its early-access window — signed-
 * in guests fall through to the existing subscriber-only VIP gate. */
function lockReasonFor(
  e: WineryEvent,
  isLoggedIn: boolean,
  isSubscriber: boolean
): "signin" | "subscriber" | null {
  if (!isLoggedIn) return "signin";
  if (isSubscriber || !e.vip_only) return null;
  const cutoff = Date.now() - VIP_EARLY_ACCESS_HOURS * 60 * 60 * 1000;
  return new Date(e.created_at).getTime() > cutoff ? "subscriber" : null;
}

/** Upcoming events grouped one entry per winery (trail order, including
 * wineries with none scheduled) — the section itself is visible to a
 * logged-out Explore visitor, but each event's real details are locked
 * behind signing in. Grouped rather than a single soonest-first list so a
 * winery with lots of upcoming events can't crowd the others out. VIP
 * events don't appear here at all — they're exclusive to the /vip page. */
export async function getUpcomingEventsByWinery(
  isLoggedIn: boolean,
  isSubscriber = false,
  trailSlug: string = DEFAULT_TRAIL_SLUG
): Promise<WineryEventGroup[]> {
  const [events, wineries] = await Promise.all([getAllWineryEvents(), getTrailWineries(trailSlug)]);
  const todayISO = new Date().toISOString().slice(0, 10);

  const eventsByWinery = new Map<string, LockableWineryEvent[]>();
  for (const e of events) {
    if (e.event_date < todayISO || e.vip_only) continue;
    const list = eventsByWinery.get(e.winery_id) ?? [];
    const lockReason = lockReasonFor(e, isLoggedIn, isSubscriber);
    list.push({ ...e, locked: lockReason !== null, lockReason });
    eventsByWinery.set(e.winery_id, list);
  }

  return wineries.map((w) => ({
    winery_id: w.id,
    winery_name: w.name,
    winery_slug: w.slug,
    events: (eventsByWinery.get(w.id) ?? []).sort((a, b) => a.event_date.localeCompare(b.event_date)),
  }));
}

/** A single winery's own upcoming events (VIP included, teased the same way
 * as everywhere else) — for that winery's detail page. */
export async function getUpcomingEventsForWinery(
  wineryId: string,
  isLoggedIn: boolean,
  isSubscriber = false
): Promise<LockableWineryEvent[]> {
  const events = await getAllWineryEvents();
  const todayISO = new Date().toISOString().slice(0, 10);

  return events
    .filter((e) => e.winery_id === wineryId && e.event_date >= todayISO)
    .map((e) => {
      const lockReason = lockReasonFor(e, isLoggedIn, isSubscriber);
      return { ...e, locked: lockReason !== null, lockReason };
    })
    .sort((a, b) => a.event_date.localeCompare(b.event_date));
}

/** One VIP event merged with its winery, for the /vip page. */
export interface VipEvent extends LockableWineryEvent {
  winery_name: string;
  winery_slug: string;
}

async function getAllActiveWineries(): Promise<Winery[]> {
  if (!isSupabaseConfigured) return SEED_WINERIES;
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.from("wineries").select("*").eq("active", true);
    if (error || !data) throw error;
    return data as Winery[];
  } catch {
    return SEED_WINERIES;
  }
}

/** Every upcoming VIP event across every winery (not trail-scoped — VIP
 * access is a Premium perk, not tied to any one trail), soonest first. */
export async function getVipEvents(isSubscriber = false): Promise<VipEvent[]> {
  const [events, wineries] = await Promise.all([getAllWineryEvents(), getAllActiveWineries()]);
  const wineryById = new Map(wineries.map((w) => [w.id, w]));
  const todayISO = new Date().toISOString().slice(0, 10);

  return events
    .filter((e) => e.vip_only && e.event_date >= todayISO && wineryById.get(e.winery_id))
    .map((e) => {
      const winery = wineryById.get(e.winery_id)!;
      // Unlike the homepage carousel, /vip was never gated behind signing in
      // at all — always pass isLoggedIn: true here so this keeps its
      // original subscriber-only (not signin-only) locking behavior.
      const lockReason = lockReasonFor(e, true, isSubscriber);
      return {
        ...e,
        locked: lockReason !== null,
        lockReason,
        winery_name: winery.name,
        winery_slug: winery.slug,
      };
    })
    .sort((a, b) => a.event_date.localeCompare(b.event_date));
}
