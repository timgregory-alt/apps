import "server-only";
import zipcodes from "zipcodes";
import { createClient, createAdminClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { SEED_WINERIES, SEED_WINES, SEED_REWARD_TIERS } from "@/lib/seed-data";
import { calculateAge, ageGroupFor, AGE_GROUPS } from "@/lib/utils";
import { isBotUserAgent } from "@/lib/bot-detection";
import type { Winery, Wine, RewardTier, UUID, BugReportStatus, TrackedLink, Trail } from "@/lib/types";
import type { PeriodTrendPoint } from "@/lib/portal";

/** Looks up the city/state for a guest's signup zip code, for the admin
 * Members list — best-effort, so an unrecognized or malformed zip just
 * shows nothing rather than an error. */
export function cityFromZip(zip: string | null): string | null {
  if (!zip) return null;
  const match = zipcodes.lookup(zip.trim().slice(0, 5));
  return match ? `${match.city}, ${match.state}` : null;
}

/** Monthly revenue per winery implied by the Moderate scenario of the
 * 70-winery revenue model (guest subscriptions + Travel Pass + Winery
 * Analytics, modeled with realistic signup/conversion/churn rates):
 * $47,240/yr at 70 wineries. Scaling by today's actual winery count keeps
 * the admin dashboard's revenue target honest while the trail is still
 * growing toward 70, rather than holding it to the full-scale number from
 * day one. */
const MODERATE_SCENARIO_ANNUAL_REVENUE_AT_70_WINERIES = 47_240;
const MODERATE_SCENARIO_WINERY_COUNT = 70;

/** This month's revenue target, scaled to the trail's current winery
 * count — admin-dashboard only. */
export function getMonthlyRevenueTarget(wineryCount: number): number {
  const perWineryPerMonth =
    MODERATE_SCENARIO_ANNUAL_REVENUE_AT_70_WINERIES / MODERATE_SCENARIO_WINERY_COUNT / 12;
  return wineryCount * perWineryPerMonth;
}

/** Display-only prices, same as SubscriptionUpsellCard's — keep in sync
 * with the actual Stripe Prices configured via STRIPE_PRICE_ID_MONTHLY /
 * STRIPE_PRICE_ID_ANNUAL / STRIPE_PRICE_ID_TRAVEL_PASS, since none of these
 * are fetched live from Stripe. Blended subscriber revenue assumes the same
 * 75% monthly / 25% annual mix used in the revenue model: 0.75 × $6.99 +
 * 0.25 × ($59.88 ÷ 12) ≈ $6.49/mo per active subscriber. */
const BLENDED_SUBSCRIBER_REVENUE_PER_MONTH = 6.49;
const TRAVEL_PASS_PRICE = 19.99;

/** How many active subscribers, or how many Travel Pass sales this month,
 * alone would add up to the given dollar target — two illustrative
 * equivalents for the admin dashboard, not a literal required split across
 * both (actual revenue is some mix of subscriptions, Travel Pass, and
 * Winery Analytics). */
export function getRevenueTargetEquivalents(targetDollars: number): {
  subscribers: number;
  travelPasses: number;
} {
  return {
    subscribers: Math.ceil(targetDollars / BLENDED_SUBSCRIBER_REVENUE_PER_MONTH),
    travelPasses: Math.ceil(targetDollars / TRAVEL_PASS_PRICE),
  };
}

/** Keep in sync with the allowlist in supabase/migrations/0076 — the only
 * emails allowed to be both winery staff and platform admin on the same
 * account. */
const ADMIN_WINERY_EXCEPTION_EMAILS = new Set(["tim.gregory@hotmail.com", "tim@woodfeatherfarm.com"]);

/** Winery staff (profiles.winery_id set) never count as admin here, even if
 * is_admin were ever also set on that same row — the platform admin
 * dashboard is a separate identity from any winery account — except for the
 * couple of owner emails above, who legitimately use the same account for
 * both. Mirrors the same rule in public.is_admin() (see migrations 0070 and
 * 0076), which is what actually gates RLS and SECURITY DEFINER reads; this
 * check is the app's own front door. */
export async function isCurrentUserAdmin(): Promise<boolean> {
  if (!isSupabaseConfigured) return false;
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return false;
    const { data } = await supabase
      .from("profiles")
      .select("is_admin, winery_id, email")
      .eq("id", user.id)
      .single();
    if (!data?.is_admin) return false;
    if (!data.winery_id) return true;
    return ADMIN_WINERY_EXCEPTION_EMAILS.has((data.email ?? "").toLowerCase());
  } catch {
    return false;
  }
}

export interface AdminStats {
  totalAccounts: number;
  totalCheckins: number;
  totalCompletions: number;
  totalWineClubClicks: number;
  totalShareEvents: number;
  totalPageViews: number;
  totalQrScans: number;
  checkinsByWinery: Record<string, number>;
  wineClubClicksByWinery: Record<string, number>;
  shareEventsByType: Record<string, number>;
  pageViewsByWinery: Record<string, number>;
  /** Page views that came specifically from scanning a winery's QR code
   * (its URL carries ?src=qr), not just any page view — lets you see
   * engagement at each physical location where a code is posted. */
  qrScansByWinery: Record<string, number>;
  multiWineryVisitors: number;
  /** Average current age of guest accounts with a birth date on file
   * (collected at signup for 21+ verification) — excludes winery-staff and
   * admin accounts, and null until at least one guest has one. */
  averageGuestAge: number | null;
  /** Same buckets as AGE_GROUPS, in that fixed order. */
  guestAgeGroups: { ageGroup: string; count: number }[];
  /** A "visit day" is one guest's calendar day of check-ins — split by
   * whether they hit exactly one winery that day or hopped between
   * several, answering "do people day-trip to one winery or make a loop
   * of it?" */
  singleWineryDayTrips: number;
  multiWineryDayTrips: number;
  shareEventsByWinery: Record<string, number>;
  subscriberGuestsByWinery: Record<string, number>;
  totalSubscriberGuests: number;
  visitsByDayOfWeek: { label: string; count: number }[];
  visitsByDaypart: { label: string; count: number }[];
}

const DAY_OF_WEEK_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAYPART_LABELS = ["Morning (6am-12pm)", "Afternoon (12-5pm)", "Evening (5-9pm)", "Night (9pm-6am)"];

const EMPTY_STATS: AdminStats = {
  totalAccounts: 0,
  totalCheckins: 0,
  totalCompletions: 0,
  totalWineClubClicks: 0,
  totalShareEvents: 0,
  totalPageViews: 0,
  totalQrScans: 0,
  checkinsByWinery: {},
  wineClubClicksByWinery: {},
  shareEventsByType: {},
  pageViewsByWinery: {},
  qrScansByWinery: {},
  multiWineryVisitors: 0,
  averageGuestAge: null,
  guestAgeGroups: AGE_GROUPS.map((ageGroup) => ({ ageGroup, count: 0 })),
  singleWineryDayTrips: 0,
  multiWineryDayTrips: 0,
  shareEventsByWinery: {},
  subscriberGuestsByWinery: {},
  totalSubscriberGuests: 0,
  visitsByDayOfWeek: DAY_OF_WEEK_LABELS.map((label) => ({ label, count: 0 })),
  visitsByDaypart: DAYPART_LABELS.map((label) => ({ label, count: 0 })),
};

export async function getAdminStats(): Promise<AdminStats> {
  if (!isSupabaseConfigured) return EMPTY_STATS;
  try {
    const supabase = await createClient();

    const [
      { count: totalAccounts },
      { data: checkins },
      { count: totalCompletions },
      { data: clicks },
      { data: shares },
      { data: rawViews },
      { data: guestBirthDates },
      { data: guestSubscriberFlags },
      { data: staffProfiles },
    ] = await Promise.all([
      supabase
        .from("profiles")
        .select("*", { count: "exact", head: true })
        .eq("is_staff_account", false)
        .eq("is_admin", false),
      supabase.from("checkins").select("winery_id, user_id, checkin_date"),
      supabase.from("trail_completions").select("*", { count: "exact", head: true }),
      supabase.from("wine_club_clicks").select("winery_id"),
      supabase.from("share_events").select("share_type, winery_id"),
      supabase.from("winery_page_views").select("winery_id, source, user_agent, user_id"),
      supabase
        .from("profiles")
        .select("birth_date")
        .eq("is_staff_account", false)
        .eq("is_admin", false)
        .not("birth_date", "is", null),
      supabase
        .from("profiles")
        .select("id, is_subscriber")
        .eq("is_staff_account", false)
        .eq("is_admin", false),
      supabase.from("profiles").select("id").or("is_admin.eq.true,is_staff_account.eq.true"),
    ]);

    // Same two filters as getHomePageViewStats — a winery's own QR-scan
    // count (shown free in their portal) and these site-wide page-view
    // stats were never protected from crawler noise or admin/staff self-
    // visits the way the homepage count is.
    const staffIds = new Set((staffProfiles ?? []).map((p) => p.id));
    const views = (rawViews ?? []).filter(
      (v) => !isBotUserAgent(v.user_agent) && !(v.user_id && staffIds.has(v.user_id))
    );

    const checkinsByWinery: Record<string, number> = {};
    // A guest can now check in at the same winery more than once (one per
    // 24 hours), so this has to count distinct wineries per guest, not raw
    // check-in rows — otherwise a repeat visitor to a single winery would
    // wrongly count as a multi-winery visitor.
    const perUserWineries: Record<string, Set<string>> = {};
    (checkins ?? []).forEach((c) => {
      checkinsByWinery[c.winery_id] = (checkinsByWinery[c.winery_id] ?? 0) + 1;
      (perUserWineries[c.user_id] ??= new Set()).add(c.winery_id);
    });
    const multiWineryVisitors = Object.values(perUserWineries).filter((s) => s.size > 1).length;

    // Whether a "day at the trail" means one winery or several — grouped
    // by the guest's local calendar day (checkin_date's date portion) so a
    // late-night stop and an early one the next morning don't get merged
    // by a UTC day boundary.
    const wineriesPerVisitDay: Record<string, Set<string>> = {};
    (checkins ?? []).forEach((c) => {
      const day = new Date(c.checkin_date as string).toDateString();
      const key = `${c.user_id}|${day}`;
      (wineriesPerVisitDay[key] ??= new Set()).add(c.winery_id);
    });
    const singleWineryDayTrips = Object.values(wineriesPerVisitDay).filter((s) => s.size === 1).length;
    const multiWineryDayTrips = Object.values(wineriesPerVisitDay).filter((s) => s.size > 1).length;

    const wineClubClicksByWinery: Record<string, number> = {};
    (clicks ?? []).forEach((c) => {
      wineClubClicksByWinery[c.winery_id] = (wineClubClicksByWinery[c.winery_id] ?? 0) + 1;
    });

    const shareEventsByType: Record<string, number> = {};
    const shareEventsByWinery: Record<string, number> = {};
    (shares ?? []).forEach((s) => {
      shareEventsByType[s.share_type] = (shareEventsByType[s.share_type] ?? 0) + 1;
      if (s.winery_id) shareEventsByWinery[s.winery_id] = (shareEventsByWinery[s.winery_id] ?? 0) + 1;
    });

    const pageViewsByWinery: Record<string, number> = {};
    const qrScansByWinery: Record<string, number> = {};
    views.forEach((v) => {
      pageViewsByWinery[v.winery_id] = (pageViewsByWinery[v.winery_id] ?? 0) + 1;
      if (v.source === "qr") qrScansByWinery[v.winery_id] = (qrScansByWinery[v.winery_id] ?? 0) + 1;
    });
    const totalQrScans = views.filter((v) => v.source === "qr").length;

    // Distinct checked-in guests who are current Premium subscribers —
    // site-wide and per-winery, so a winery can see what share of their
    // traffic already gets the 2x-points/VIP-access treatment.
    const subscriberIds = new Set((guestSubscriberFlags ?? []).filter((p) => p.is_subscriber).map((p) => p.id));
    const subscriberGuestsByWinery: Record<string, number> = {};
    Object.entries(perUserWineries).forEach(([userId, wineries]) => {
      if (!subscriberIds.has(userId)) return;
      wineries.forEach((wineryId) => {
        subscriberGuestsByWinery[wineryId] = (subscriberGuestsByWinery[wineryId] ?? 0) + 1;
      });
    });
    const totalSubscriberGuests = Object.keys(perUserWineries).filter((id) => subscriberIds.has(id)).length;

    // Peak visit day-of-week and time-of-day, site-wide.
    const dayOfWeekCounts = DAY_OF_WEEK_LABELS.map((label) => ({ label, count: 0 }));
    const daypartCounts = DAYPART_LABELS.map((label) => ({ label, count: 0 }));
    (checkins ?? []).forEach((c) => {
      const d = new Date(c.checkin_date as string);
      dayOfWeekCounts[d.getDay()].count++;
      const hour = d.getHours();
      const daypartIndex = hour < 6 ? 3 : hour < 12 ? 0 : hour < 17 ? 1 : hour < 21 ? 2 : 3;
      daypartCounts[daypartIndex].count++;
    });

    const ages = (guestBirthDates ?? []).map((g) => calculateAge(g.birth_date as string));
    const averageGuestAge =
      ages.length > 0 ? Math.round((ages.reduce((sum, a) => sum + a, 0) / ages.length) * 10) / 10 : null;

    const ageGroupCounts: Record<string, number> = {};
    ages.forEach((a) => {
      const group = ageGroupFor(a);
      ageGroupCounts[group] = (ageGroupCounts[group] ?? 0) + 1;
    });
    const guestAgeGroups = AGE_GROUPS.map((ageGroup) => ({ ageGroup, count: ageGroupCounts[ageGroup] ?? 0 }));

    return {
      totalAccounts: totalAccounts ?? 0,
      totalCheckins: (checkins ?? []).length,
      totalCompletions: totalCompletions ?? 0,
      totalWineClubClicks: (clicks ?? []).length,
      totalShareEvents: (shares ?? []).length,
      totalPageViews: views.length,
      totalQrScans,
      checkinsByWinery,
      wineClubClicksByWinery,
      pageViewsByWinery,
      qrScansByWinery,
      shareEventsByType,
      multiWineryVisitors,
      averageGuestAge,
      guestAgeGroups,
      singleWineryDayTrips,
      multiWineryDayTrips,
      shareEventsByWinery,
      subscriberGuestsByWinery,
      totalSubscriberGuests,
      visitsByDayOfWeek: dayOfWeekCounts,
      visitsByDaypart: daypartCounts,
    };
  } catch {
    return EMPTY_STATS;
  }
}

/** Site-wide last-7-days vs prior 7, and last-30-days vs prior 30, per
 * metric — same shape as getWineryPeriodTrends but scoped to the whole
 * trail. Keyed by metric name: "new_accounts", "checkins",
 * "trail_completions", "wine_club_clicks", "page_views", "qr_scans",
 * "share_events", "subscriber_guests". */
export async function getAdminPeriodTrends(): Promise<Record<string, PeriodTrendPoint>> {
  if (!isSupabaseConfigured) return {};
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("admin_period_trends");
    if (error || !data) throw error;

    const rows = data as {
      metric: string;
      this_week: number | null;
      last_week: number | null;
      last_30: number | null;
      prev_30: number | null;
    }[];
    const byMetric: Record<string, PeriodTrendPoint> = {};
    rows.forEach((r) => {
      byMetric[r.metric] = { thisWeek: r.this_week, lastWeek: r.last_week, last30: r.last_30, prev30: r.prev_30 };
    });
    return byMetric;
  } catch {
    return {};
  }
}

/** One point per day for the last 30 days, per metric — same metric keys
 * as getAdminPeriodTrends, for the stat-card hover sparklines. Every day
 * in the window appears even with a value of 0, so the line never has
 * gaps. */
export interface DailyTrendPoint {
  day: string;
  value: number;
}

export async function getAdminDailyTrends(): Promise<Record<string, DailyTrendPoint[]>> {
  if (!isSupabaseConfigured) return {};
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("admin_daily_trends");
    if (error || !data) throw error;

    const rows = data as { metric: string; day: string; value: number }[];
    const byMetric: Record<string, DailyTrendPoint[]> = {};
    rows.forEach((r) => {
      (byMetric[r.metric] ??= []).push({ day: r.day, value: r.value });
    });
    Object.values(byMetric).forEach((series) => series.sort((a, b) => a.day.localeCompare(b.day)));
    return byMetric;
  } catch {
    return {};
  }
}

export async function getAllWineriesAdmin(): Promise<Winery[]> {
  if (!isSupabaseConfigured) return SEED_WINERIES;
  try {
    const supabase = await createClient();
    const { data } = await supabase.from("wineries").select("*").order("sort_order");
    return (data as Winery[]) ?? [];
  } catch {
    return SEED_WINERIES;
  }
}

export async function getAllTrailsAdmin(): Promise<Trail[]> {
  if (!isSupabaseConfigured) return [];
  try {
    const supabase = await createClient();
    const { data } = await supabase.from("trails").select("*").order("sort_order");
    return (data as Trail[]) ?? [];
  } catch {
    return [];
  }
}

export interface TrailAssignment {
  trail_id: string;
  winery_id: string;
  display_order: number;
}

/** Every trail-winery assignment across the whole roster, raw — the admin
 * Trails board groups these by trail_id itself (and treats any winery with
 * no row here as unassigned) rather than this function pre-grouping them,
 * so the client can keep its own optimistic drag state in sync with
 * exactly this shape. */
export async function getAllTrailAssignmentsAdmin(): Promise<TrailAssignment[]> {
  if (!isSupabaseConfigured) return [];
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from("trail_wineries")
      .select("trail_id, winery_id, display_order")
      .order("display_order");
    return (data as TrailAssignment[]) ?? [];
  } catch {
    return [];
  }
}

export interface WineryStaffAccount {
  id: UUID;
  email: string | null;
  name: string | null;
  created_at: string;
  /** From Supabase Auth, not profiles — null means invited but never
   * actually signed in. Useful for telling "has portal access" apart from
   * "is actually using it," especially for a less tech-comfortable owner. */
  last_sign_in_at: string | null;
}

/** Accounts with portal access to one winery — never guests, only profiles
 * an admin has explicitly granted via winery_staff_access. A profile can
 * have access to more than one winery (e.g. Big Creek's two locations
 * under one login), so this reads the grant table rather than
 * profiles.winery_id, which only ever reflects one "primary" winery. */
export async function getWineryStaffAdmin(wineryId: string): Promise<WineryStaffAccount[]> {
  if (!isSupabaseConfigured) return [];
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from("winery_staff_access")
      .select("created_at, profiles(id, email, name)")
      .eq("winery_id", wineryId)
      .order("created_at", { ascending: true });

    const rows = (data ?? [])
      .map((row) => {
        const profile = row.profiles as unknown as { id: UUID; email: string | null; name: string | null } | null;
        return profile ? { id: profile.id, email: profile.email, name: profile.name, created_at: row.created_at } : null;
      })
      .filter((row): row is Omit<WineryStaffAccount, "last_sign_in_at"> => !!row);

    // Last-sign-in lives in Supabase Auth, not profiles — one lookup per
    // staff member via the admin API. Winery staff lists are small (a
    // handful of people), so this is cheap even done one at a time.
    const adminClient = await createAdminClient();
    const withLastSignIn = await Promise.all(
      rows.map(async (row) => {
        try {
          const { data: userData } = await adminClient.auth.admin.getUserById(row.id);
          return { ...row, last_sign_in_at: userData.user?.last_sign_in_at ?? null };
        } catch {
          return { ...row, last_sign_in_at: null };
        }
      })
    );
    return withLastSignIn;
  } catch {
    return [];
  }
}

export interface WineryStaffLoginSummary {
  staffCount: number;
  /** Most recent sign-in across every staff member with access to this
   * winery — null if nobody invited there has ever actually signed in. */
  mostRecentSignIn: string | null;
}

/** One summary per winery (keyed by winery id) for the Wineries list —
 * lets an admin see at a glance which locations have staff who've actually
 * logged into the portal versus ones that were invited and went quiet,
 * without clicking into each winery's own Portal Access panel. */
export async function getWineryStaffLoginSummaryAdmin(): Promise<Record<string, WineryStaffLoginSummary>> {
  if (!isSupabaseConfigured) return {};
  try {
    const supabase = await createClient();
    const { data } = await supabase.from("winery_staff_access").select("winery_id, profile_id");
    if (!data || data.length === 0) return {};

    const uniqueProfileIds = [...new Set(data.map((r) => r.profile_id))];
    const adminClient = await createAdminClient();
    const lastSignInByProfile = new Map<string, string | null>();
    await Promise.all(
      uniqueProfileIds.map(async (id) => {
        try {
          const { data: userData } = await adminClient.auth.admin.getUserById(id);
          lastSignInByProfile.set(id, userData.user?.last_sign_in_at ?? null);
        } catch {
          lastSignInByProfile.set(id, null);
        }
      })
    );

    const summary: Record<string, WineryStaffLoginSummary> = {};
    data.forEach((row) => {
      const entry = summary[row.winery_id] ?? { staffCount: 0, mostRecentSignIn: null };
      entry.staffCount += 1;
      const signIn = lastSignInByProfile.get(row.profile_id) ?? null;
      if (signIn && (!entry.mostRecentSignIn || signIn > entry.mostRecentSignIn)) {
        entry.mostRecentSignIn = signIn;
      }
      summary[row.winery_id] = entry;
    });
    return summary;
  } catch {
    return {};
  }
}

export async function getWineryByIdAdmin(id: string): Promise<Winery | null> {
  if (!isSupabaseConfigured) return SEED_WINERIES.find((w) => w.id === id) ?? null;
  try {
    const supabase = await createClient();
    const { data } = await supabase.from("wineries").select("*").eq("id", id).single();
    return (data as Winery) ?? null;
  } catch {
    return null;
  }
}

export async function getWineryWinesAdmin(wineryId: string): Promise<Wine[]> {
  if (!isSupabaseConfigured) {
    return SEED_WINES.filter((w) => w.winery_id === wineryId).sort((a, b) => a.sort_order - b.sort_order);
  }
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from("wines")
      .select("*")
      .eq("winery_id", wineryId)
      .order("sort_order");
    return (data as Wine[]) ?? [];
  } catch {
    return [];
  }
}

export async function getAllRewardTiersAdmin(): Promise<RewardTier[]> {
  if (!isSupabaseConfigured) {
    return [...SEED_REWARD_TIERS].sort((a, b) => a.sort_order - b.sort_order);
  }
  try {
    const supabase = await createClient();
    const { data } = await supabase.from("reward_tiers").select("*").order("sort_order");
    return (data as RewardTier[]) ?? [];
  } catch {
    return [];
  }
}

/** A 4 or 5 star rating counts as "liked" — there's no separate like/dislike field anymore. */
export const LIKED_RATING_THRESHOLD = 4;

export interface WineryLikeStat {
  wineryId: string;
  wineryName: string;
  likedCount: number;
}

export interface WineLikeStat {
  wineId: string;
  wineName: string;
  wineryId: string;
  wineryName: string;
  likedCount: number;
}

export interface WineLikeStats {
  byWinery: WineryLikeStat[];
  topWines: WineLikeStat[];
}

const EMPTY_WINE_LIKE_STATS: WineLikeStats = { byWinery: [], topWines: [] };

export async function getWineLikeStats(): Promise<WineLikeStats> {
  if (!isSupabaseConfigured) return EMPTY_WINE_LIKE_STATS;
  try {
    const supabase = await createClient();
    const [{ data: tastings }, wineries] = await Promise.all([
      supabase
        .from("wine_tastings")
        .select("wines(id, name, winery_id)")
        .gte("rating", LIKED_RATING_THRESHOLD),
      getAllWineriesAdmin(),
    ]);
    if (!tastings) return EMPTY_WINE_LIKE_STATS;

    const wineryNameById = new Map(wineries.map((w) => [w.id, w.name]));
    const wineryLikedCounts = new Map<string, number>();
    const wineStats = new Map<string, WineLikeStat>();

    for (const row of tastings as unknown as {
      wines: { id: string; name: string; winery_id: string } | null;
    }[]) {
      const wine = row.wines;
      if (!wine) continue;

      wineryLikedCounts.set(wine.winery_id, (wineryLikedCounts.get(wine.winery_id) ?? 0) + 1);

      const existing = wineStats.get(wine.id);
      if (existing) {
        existing.likedCount += 1;
      } else {
        wineStats.set(wine.id, {
          wineId: wine.id,
          wineName: wine.name,
          wineryId: wine.winery_id,
          wineryName: wineryNameById.get(wine.winery_id) ?? "Unknown",
          likedCount: 1,
        });
      }
    }

    const byWinery = wineries
      .map((w) => ({
        wineryId: w.id,
        wineryName: w.name,
        likedCount: wineryLikedCounts.get(w.id) ?? 0,
      }))
      .sort((a, b) => b.likedCount - a.likedCount);

    const topWines = Array.from(wineStats.values())
      .sort((a, b) => b.likedCount - a.likedCount)
      .slice(0, 10);

    return { byWinery, topWines };
  } catch {
    return EMPTY_WINE_LIKE_STATS;
  }
}

export interface AppFeedbackEntry {
  id: string;
  rating: number;
  feedback: string | null;
  created_at: string;
  memberName: string;
  memberEmail: string | null;
  memberCity: string | null;
}

export interface AppRatingStats {
  average: number;
  count: number;
  distribution: Record<1 | 2 | 3 | 4 | 5, number>;
  recentFeedback: AppFeedbackEntry[];
}

const EMPTY_APP_RATING_STATS: AppRatingStats = {
  average: 0,
  count: 0,
  distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
  recentFeedback: [],
};

export async function getAppRatingStats(): Promise<AppRatingStats> {
  if (!isSupabaseConfigured) return EMPTY_APP_RATING_STATS;
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from("app_ratings")
      .select("id, user_id, rating, feedback, created_at, archived")
      .order("created_at", { ascending: false });
    if (!data || data.length === 0) return EMPTY_APP_RATING_STATS;

    // Archiving only hides a card from the dashboard list below — it's
    // still a real rating, so it stays in the average/count/distribution.
    const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } as Record<1 | 2 | 3 | 4 | 5, number>;
    let total = 0;
    for (const row of data) {
      distribution[row.rating as 1 | 2 | 3 | 4 | 5]++;
      total += row.rating;
    }

    // Show every non-archived rating, not just ones with written feedback —
    // a star-only submission is still a submission.
    const feedbackRows = data.filter((r) => !r.archived).slice(0, 10);

    // app_ratings.user_id references auth.users, not public.profiles, so there's
    // no FK PostgREST can embed through — look member names up separately.
    const userIds = [...new Set(feedbackRows.map((r) => r.user_id))];
    const memberById = new Map<string, { name: string | null; email: string | null; zip_code: string | null }>();
    if (userIds.length > 0) {
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, name, email, zip_code")
        .in("id", userIds);
      (profiles ?? []).forEach((p) =>
        memberById.set(p.id, { name: p.name, email: p.email, zip_code: p.zip_code })
      );
    }

    const recentFeedback = feedbackRows.map((r) => {
      const member = memberById.get(r.user_id);
      return {
        id: r.id,
        rating: r.rating,
        feedback: r.feedback,
        created_at: r.created_at,
        memberName: member?.name || member?.email || "Member",
        memberEmail: member?.email ?? null,
        memberCity: cityFromZip(member?.zip_code ?? null),
      };
    });

    return {
      average: total / data.length,
      count: data.length,
      distribution,
      recentFeedback,
    };
  } catch {
    return EMPTY_APP_RATING_STATS;
  }
}

export interface WineryFeedbackEntry {
  id: string;
  wineryName: string;
  feedback: string;
  created_at: string;
}

/** Recent, non-archived winery feedback across every winery, newest
 * first — shown on the admin dashboard's "Winery Feedback" section. RLS on
 * winery_feedback already lets an admin read every row. */
export async function getWineryFeedbackAdmin(): Promise<WineryFeedbackEntry[]> {
  if (!isSupabaseConfigured) return [];
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("winery_feedback")
      .select("id, winery_id, feedback, created_at")
      .eq("archived", false)
      .order("created_at", { ascending: false })
      .limit(10);
    if (error || !data) throw error;

    const wineryIds = [...new Set(data.map((r) => r.winery_id))];
    const nameById = new Map<string, string>();
    if (wineryIds.length > 0) {
      const { data: wineries } = await supabase.from("wineries").select("id, name").in("id", wineryIds);
      (wineries ?? []).forEach((w) => nameById.set(w.id, w.name));
    }

    return data.map((r) => ({
      id: r.id,
      wineryName: nameById.get(r.winery_id) ?? "Unknown winery",
      feedback: r.feedback,
      created_at: r.created_at,
    }));
  } catch {
    return [];
  }
}

export interface HomePageViewStats {
  total: number;
  last7Days: number;
  /** Bot-filtered view counts grouped by the ?src= tag the visit arrived
   * with — "organic" for no tag at all, "qr" for the general app QR code,
   * or a tracked link's own slug (see tracked_links). This is the "where
   * are these views actually coming from" breakdown. */
  bySource: Record<string, number>;
  /** Bot-filtered view counts grouped by country (from Vercel's
   * x-vercel-ip-country header, captured passively — no permission prompt).
   * Limited to US views only — this app only serves Tennessee wineries, so
   * non-US traffic that slips past bot detection is noise (VPNs, scrapers,
   * stray bots) rather than real prospective visitors worth breaking out. */
  byCountry: Record<string, number>;
  /** Same idea as byCountry (US-only), from Vercel's x-vercel-ip-city header. */
  byCity: Record<string, number>;
}

const EMPTY_HOME_PAGE_VIEW_STATS: HomePageViewStats = {
  total: 0,
  last7Days: 0,
  bySource: {},
  byCountry: {},
  byCity: {},
};

/** Every homepage visit — organic traffic and anyone arriving via a QR code
 * or tracked link alike — minus known bots/crawlers/link-preview fetchers
 * (see isBotUserAgent) and minus any visit logged while signed in as an
 * admin or winery-staff account (your own testing/browsing, not a real
 * guest). Rows logged before user_agent capture was added have no value to
 * check and are kept, since we never had a way to tell for those. A
 * signed-out self-visit (not logged in while testing) can't be filtered
 * this way — there's no id to match it against. */
export async function getHomePageViewStats(): Promise<HomePageViewStats> {
  if (!isSupabaseConfigured) return EMPTY_HOME_PAGE_VIEW_STATS;
  try {
    const supabase = await createClient();
    const [{ data, error }, { data: staffProfiles }] = await Promise.all([
      supabase.from("home_page_views").select("user_agent, created_at, source, user_id, country, city"),
      supabase.from("profiles").select("id").or("is_admin.eq.true,is_staff_account.eq.true"),
    ]);
    if (error || !data) throw error;

    const staffIds = new Set((staffProfiles ?? []).map((p) => p.id));
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const human = data.filter((row) => !isBotUserAgent(row.user_agent) && !(row.user_id && staffIds.has(row.user_id)));
    const last7Days = human.filter((row) => new Date(row.created_at).getTime() >= sevenDaysAgo).length;

    const bySource: Record<string, number> = {};
    const byCountry: Record<string, number> = {};
    const byCity: Record<string, number> = {};
    human.forEach((row) => {
      const sourceKey = row.source ?? "organic";
      bySource[sourceKey] = (bySource[sourceKey] ?? 0) + 1;
      // Country/city breakdown is US-only — see the HomePageViewStats comment.
      if (row.country !== "US") return;
      byCountry[row.country] = (byCountry[row.country] ?? 0) + 1;
      const cityKey = row.city ?? "Unknown";
      byCity[cityKey] = (byCity[cityKey] ?? 0) + 1;
    });

    return { total: human.length, last7Days, bySource, byCountry, byCity };
  } catch {
    return EMPTY_HOME_PAGE_VIEW_STATS;
  }
}

export interface TrackedLinkWithStats extends TrackedLink {
  totalClicks: number;
  last7DaysClicks: number;
}

/** Every tracked redirect link (/t/<slug>) with its click counts — shown on
 * the admin dashboard's Links page. Click counts are aggregated in JS
 * rather than a SQL GROUP BY since the row count here is expected to stay
 * small (a handful of campaigns/QR codes, not per-guest volume). */
export async function getTrackedLinksAdmin(): Promise<TrackedLinkWithStats[]> {
  if (!isSupabaseConfigured) return [];
  try {
    const supabase = await createClient();
    const { data: links, error } = await supabase
      .from("tracked_links")
      .select("*")
      .order("created_at", { ascending: false });
    if (error || !links) throw error;

    const { data: clicks } = await supabase.from("link_clicks").select("link_id, created_at");
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const countsByLink = new Map<string, { total: number; last7: number }>();
    (clicks ?? []).forEach((c) => {
      const entry = countsByLink.get(c.link_id) ?? { total: 0, last7: 0 };
      entry.total++;
      if (new Date(c.created_at).getTime() >= sevenDaysAgo) entry.last7++;
      countsByLink.set(c.link_id, entry);
    });

    return (links as TrackedLink[]).map((link) => {
      const counts = countsByLink.get(link.id) ?? { total: 0, last7: 0 };
      return { ...link, totalClicks: counts.total, last7DaysClicks: counts.last7 };
    });
  } catch {
    return [];
  }
}

export interface GatedActionAttemptStats {
  total: number;
  last7Days: number;
  byAction: Record<string, number>;
}

const EMPTY_GATED_ACTION_ATTEMPT_STATS: GatedActionAttemptStats = { total: 0, last7Days: 0, byAction: {} };

/** How many times a signed-out visitor attempted something that requires an
 * account (check-in, rating a wine, etc.) and got sent to /login — the
 * signal that someone engaged deep enough to hit the wall, as opposed to
 * just browsing and leaving. */
export async function getGatedActionAttemptStats(): Promise<GatedActionAttemptStats> {
  if (!isSupabaseConfigured) return EMPTY_GATED_ACTION_ATTEMPT_STATS;
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.from("gated_action_attempts").select("action, created_at");
    if (error || !data) throw error;

    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const byAction: Record<string, number> = {};
    let last7Days = 0;
    data.forEach((row) => {
      byAction[row.action] = (byAction[row.action] ?? 0) + 1;
      if (new Date(row.created_at).getTime() >= sevenDaysAgo) last7Days++;
    });

    return { total: data.length, last7Days, byAction };
  } catch {
    return EMPTY_GATED_ACTION_ATTEMPT_STATS;
  }
}

export interface BugReportEntry {
  id: string;
  description: string;
  page_url: string | null;
  status: BugReportStatus;
  created_at: string;
  memberName: string;
  memberEmail: string | null;
}

/** Open bug reports first, then recently resolved ones — newest within each
 * group — shown on the admin dashboard's "Bug Reports" section. RLS on
 * bug_reports already lets an admin read every row. */
export async function getBugReportsAdmin(): Promise<BugReportEntry[]> {
  if (!isSupabaseConfigured) return [];
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("bug_reports")
      .select("id, user_id, description, page_url, status, created_at")
      .order("status", { ascending: true })
      .order("created_at", { ascending: false })
      .limit(30);
    if (error || !data) throw error;

    const userIds = [...new Set(data.map((r) => r.user_id))];
    const memberById = new Map<string, { name: string | null; email: string | null }>();
    if (userIds.length > 0) {
      const { data: profiles } = await supabase.from("profiles").select("id, name, email").in("id", userIds);
      (profiles ?? []).forEach((p) => memberById.set(p.id, { name: p.name, email: p.email }));
    }

    return data.map((r) => {
      const member = memberById.get(r.user_id);
      return {
        id: r.id,
        description: r.description,
        page_url: r.page_url,
        status: r.status as BugReportStatus,
        created_at: r.created_at,
        memberName: member?.name || member?.email || "Guest",
        memberEmail: member?.email ?? null,
      };
    });
  } catch {
    return [];
  }
}

export interface MemberRow {
  id: UUID;
  name: string | null;
  email: string | null;
  zip_code: string | null;
  is_subscriber: boolean;
  subscription_status: string | null;
  agreed_to_terms_at: string | null;
  created_at: string;
  /** "qr" for the general app QR code, null for ordinary/organic signup —
   * mirrors the same convention as home_page_views.source. Independent of
   * signupWineryName, which is set only when the QR was a specific
   * winery's (not the general app QR). */
  signup_source: string | null;
  /** The winery whose QR code led to this signup, if any — distinct from
   * profiles.winery_id, which is a staff account's assigned winery. */
  signupWineryName: string | null;
  /** Set once a member clicks "Unsubscribe" in a bulk email's footer — null
   * for the many members who've never sent that signal either way. Checked
   * by sendMemberEmailAction regardless of which audience put them there,
   * including an explicit "custom" pick. */
  email_unsubscribed_at: string | null;
}

/** All signed-up guest members, oldest first — used for the admin CSV
 * export and the Members page. Excludes winery staff and admin accounts
 * (same is_staff_account/is_admin filter used everywhere else "guests" are
 * counted) since those aren't real members, they're logins we created.
 * is_staff_account stays true even after portal access is later revoked —
 * unlike winery_id, it doesn't un-flag someone just because they stopped
 * having access. */
export async function getAllMembersAdmin(): Promise<MemberRow[]> {
  if (!isSupabaseConfigured) return [];
  const supabase = await createClient();

  try {
    const { data, error } = await supabase
      .from("profiles")
      .select(
        "id, name, email, zip_code, is_subscriber, subscription_status, agreed_to_terms_at, created_at, signup_source, email_unsubscribed_at, signup_winery:wineries!signup_winery_id(name)"
      )
      .eq("is_staff_account", false)
      .eq("is_admin", false)
      .order("created_at", { ascending: true });
    if (error) throw error;

    return (data ?? []).map((row) => {
      const winery = row.signup_winery as unknown as { name: string } | null;
      return {
        id: row.id,
        name: row.name,
        email: row.email,
        zip_code: row.zip_code,
        is_subscriber: row.is_subscriber,
        subscription_status: row.subscription_status,
        agreed_to_terms_at: row.agreed_to_terms_at,
        created_at: row.created_at,
        signup_source: row.signup_source,
        signupWineryName: winery?.name ?? null,
        email_unsubscribed_at: row.email_unsubscribed_at,
      };
    });
  } catch {
    // Falls back to the pre-signup-attribution/pre-unsubscribe shape —
    // keeps the Members page working even if migration 0092 or 0094
    // hasn't been run yet, instead of the whole list silently going blank.
    try {
      const { data } = await supabase
        .from("profiles")
        .select("id, name, email, zip_code, is_subscriber, subscription_status, agreed_to_terms_at, created_at")
        .eq("is_staff_account", false)
        .eq("is_admin", false)
        .order("created_at", { ascending: true });
      return ((data as MemberRow[] | null) ?? []).map((row) => ({
        ...row,
        signup_source: null,
        signupWineryName: null,
        email_unsubscribed_at: null,
      }));
    } catch {
      return [];
    }
  }
}

/** Members who signed up at least `minDaysOld` days ago and have never
 * completed a check-in anywhere on the trail — the "signed up but never
 * came back" re-engagement audience. The grace period keeps brand-new
 * signups out of the list before they've had a real chance to visit. */
export async function getMembersWithoutCheckinAdmin(minDaysOld = 7): Promise<MemberRow[]> {
  if (!isSupabaseConfigured) return [];
  try {
    const supabase = await createClient();
    const cutoff = new Date(Date.now() - minDaysOld * 24 * 60 * 60 * 1000).toISOString();
    const [{ data: members }, { data: checkins }] = await Promise.all([
      supabase
        .from("profiles")
        .select(
          "id, name, email, zip_code, is_subscriber, subscription_status, agreed_to_terms_at, created_at, email_unsubscribed_at"
        )
        .eq("is_staff_account", false)
        .eq("is_admin", false)
        .lte("created_at", cutoff)
        .order("created_at", { ascending: true }),
      supabase.from("checkins").select("user_id"),
    ]);
    const checkedInIds = new Set((checkins ?? []).map((c) => c.user_id));
    return ((members as MemberRow[]) ?? []).filter((m) => !checkedInIds.has(m.id));
  } catch {
    return [];
  }
}

export interface UpcomingEventForEmail {
  title: string;
  description: string | null;
  eventDate: string;
  eventTime: string | null;
  wineryName: string;
  wineryCity: string;
  wineryState: string;
  winerySlug: string;
}

/** Upcoming, non-VIP events across every active winery, soonest first — for
 * pre-filling the admin "Email Members" template with what's actually
 * coming up, rather than a static list someone has to remember to edit
 * (and that goes stale the moment it's sent twice). VIP-only events are
 * left out since this goes to every member, not just subscribers. */
export async function getUpcomingEventsForEmailAdmin(limit = 6): Promise<UpcomingEventForEmail[]> {
  if (!isSupabaseConfigured) return [];
  try {
    const supabase = await createClient();
    const todayISO = new Date().toISOString().slice(0, 10);
    const { data } = await supabase
      .from("winery_events")
      .select("title, description, event_date, event_time, vip_only, wineries(name, city, state, slug, active)")
      .gte("event_date", todayISO)
      .eq("vip_only", false)
      .order("event_date", { ascending: true });

    return (data ?? [])
      .map((e) => {
        const winery = e.wineries as unknown as {
          name: string;
          city: string;
          state: string;
          slug: string;
          active: boolean;
        } | null;
        if (!winery || !winery.active) return null;
        return {
          title: e.title,
          description: e.description,
          eventDate: e.event_date,
          eventTime: e.event_time,
          wineryName: winery.name,
          wineryCity: winery.city,
          wineryState: winery.state,
          winerySlug: winery.slug,
        };
      })
      .filter((e): e is UpcomingEventForEmail => !!e)
      .slice(0, limit);
  } catch {
    return [];
  }
}

export interface EmailSendSummary {
  id: string;
  subject: string;
  audience: string;
  recipientCount: number;
  openedCount: number;
  sentAt: string;
}

/** Recent admin bulk-email sends with an open count per send, for the Email
 * tab's "Recent Sends" list — scoped to this feature's own tracking pixel
 * (see /api/email-open/[id]), not Resend's own dashboard metrics. Returns
 * [] (not an error) if migration 0093 hasn't been run yet, same graceful-
 * degradation approach as getAllMembersAdmin's signup-attribution fallback. */
export async function getRecentEmailSendsAdmin(limit = 10): Promise<EmailSendSummary[]> {
  if (!isSupabaseConfigured) return [];
  try {
    const supabase = await createClient();
    const { data: sends, error } = await supabase
      .from("email_sends")
      .select("id, subject, audience, recipient_count, sent_at")
      .order("sent_at", { ascending: false })
      .limit(limit);
    if (error || !sends || sends.length === 0) return [];

    const sendIds = sends.map((s) => s.id);
    const { data: recipients } = await supabase
      .from("email_send_recipients")
      .select("send_id, opened_at")
      .in("send_id", sendIds);

    const openedBySend = new Map<string, number>();
    (recipients ?? []).forEach((r) => {
      if (r.opened_at) openedBySend.set(r.send_id, (openedBySend.get(r.send_id) ?? 0) + 1);
    });

    return sends.map((s) => ({
      id: s.id,
      subject: s.subject,
      audience: s.audience,
      recipientCount: s.recipient_count,
      openedCount: openedBySend.get(s.id) ?? 0,
      sentAt: s.sent_at,
    }));
  } catch {
    return [];
  }
}
