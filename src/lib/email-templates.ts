import type { UpcomingEventForEmail } from "@/lib/admin";

/** Branded HTML email templates for the admin "Email Members" feature.
 * Each template's html uses {{name}} and {{unsubscribe_url}} as
 * per-recipient substitution tokens (see sendBulkEmail in email.ts).
 * Dark-mode-safe: declares color-scheme light-only and repeats every
 * color under a prefers-color-scheme:dark override, since Apple Mail/
 * other clients otherwise auto-recolor emails that don't opt out
 * explicitly. */

const EMAIL_HEAD = `<head>
<meta charset="utf-8">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@1,600&family=Fraunces:ital,wght@0,500;0,600;1,500&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
  :root { color-scheme: light only; supported-color-schemes: light only; }
  @media (prefers-color-scheme: dark) {
    .twt-outer-bg { background: #f2ead9 !important; }
    .twt-card-bg { background: #ffffff !important; }
    .twt-header-bg { background: #5e1a2e !important; }
    .twt-header-caps { color: #faf6ee !important; }
    .twt-header-script { color: #e8dcb8 !important; }
    .twt-headline { color: #24211d !important; }
    .twt-body-text { color: #3a352e !important; }
    .twt-strong { color: #24211d !important; }
    .twt-eyebrow { color: #b0904f !important; }
    .twt-callout-bg { background: #faf6ee !important; border-left-color: #b0904f !important; }
    .twt-callout-title { color: #24211d !important; }
    .twt-callout-text { color: #3a352e !important; }
    .twt-highlight { color: #5e1a2e !important; }
    .twt-button-bg { background: #5e1a2e !important; }
    .twt-button-text { color: #faf6ee !important; }
    .twt-muted-text { color: #76726a !important; }
    .twt-link { color: #5e1a2e !important; }
    .twt-footer-bg { background: #faf6ee !important; }
    .twt-footer-text { color: #9a948a !important; }
    .twt-event-bg { background: #faf6ee !important; }
  }
</style>
</head>`;

const EMAIL_HEADER = `<tr><td bgcolor="#5e1a2e" class="twt-header-bg" style="background:#5e1a2e; padding:32px 40px; text-align:center;">
    <svg width="56" height="64" viewBox="0 0 200 230" xmlns="http://www.w3.org/2000/svg" style="display:block; margin:0 auto 8px;">
      <path d="M100 10 C 98 16, 99 22, 100 28" stroke="#faf6ee" stroke-width="3.5" fill="none" stroke-linecap="round" />
      <path d="M100 20 C 112 8, 132 10, 138 22 C 132 34, 112 34, 100 20 Z" fill="#faf6ee" />
      <circle cx="70" cy="70" r="15" fill="#e8dcb8" /><circle cx="100" cy="68" r="15" fill="#e8dcb8" /><circle cx="130" cy="70" r="15" fill="#e8dcb8" />
      <circle cx="55" cy="96" r="15" fill="#e8dcb8" /><circle cx="85" cy="96" r="15" fill="#e8dcb8" /><circle cx="115" cy="96" r="15" fill="#e8dcb8" /><circle cx="145" cy="96" r="15" fill="#e8dcb8" />
      <circle cx="70" cy="122" r="14" fill="#e8dcb8" /><circle cx="100" cy="122" r="14" fill="#e8dcb8" /><circle cx="130" cy="122" r="14" fill="#e8dcb8" />
      <circle cx="85" cy="146" r="13" fill="#e8dcb8" /><circle cx="115" cy="146" r="13" fill="#e8dcb8" />
      <circle cx="100" cy="168" r="12" fill="#e8dcb8" />
    </svg>
    <p class="twt-header-caps" style="margin:0; font-family:'Inter',Arial,sans-serif; font-weight:700; font-size:13px; letter-spacing:3px; color:#faf6ee;">TENNESSEE</p>
    <p class="twt-header-script" style="margin:0; font-family:'Cormorant Garamond',Georgia,serif; font-style:italic; font-weight:600; font-size:32px; color:#e8dcb8; line-height:1.1;">Wine Trails</p>
  </td></tr>`;

const EMAIL_FOOTER = `<tr><td bgcolor="#faf6ee" class="twt-footer-bg" style="background:#faf6ee; padding:18px 40px; text-align:center; border-top:1px solid #e5ded0;">
    <p class="twt-footer-text" style="margin:0; font-size:12px; color:#9a948a;">Tennessee Wine Trails &middot; winetrailonline.com</p>
    <p class="twt-footer-text" style="margin:6px 0 0; font-size:11px; color:#9a948a;">
      <a href="{{unsubscribe_url}}" style="color:#9a948a; text-decoration:underline;">Unsubscribe from these emails</a>
    </p>
  </td></tr>`;

function wrapEmail(bodyRows: string): string {
  return `<!doctype html>
<html>
${EMAIL_HEAD}
<body style="margin:0; padding:0; background:#f2ead9; font-family:'Inter',Arial,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f2ead9" class="twt-outer-bg" style="background:#f2ead9; padding:32px 0;">
<tr><td align="center">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" bgcolor="#ffffff" class="twt-card-bg" style="background:#ffffff; border-radius:16px; overflow:hidden; max-width:560px;">
${EMAIL_HEADER}
${bodyRows}
${EMAIL_FOOTER}
</table>
</td></tr>
</table>
</body>
</html>
`;
}

const REFERRAL_CALLOUT = `<tr><td style="padding:28px 40px 0;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#faf6ee" class="twt-callout-bg" style="background:#faf6ee; border-left:3px solid #b0904f; border-radius:8px;">
      <tr><td style="padding:18px 22px;">
        <p class="twt-callout-title" style="margin:0 0 6px; font-family:'Fraunces',Georgia,serif; font-style:italic; font-size:16px; color:#24211d;">Did you know?</p>
        <p class="twt-callout-text" style="margin:0; font-size:14.5px; line-height:1.55; color:#3a352e;">
          Every friend you refer who signs up and checks in at a winery earns you <b class="twt-highlight" style="color:#5e1a2e;">50 bonus points</b> &mdash; no limit on how many friends you can refer. It's one of the easiest ways to stack up points toward your next reward.
        </p>
      </td></tr>
    </table>
  </td></tr>

  <tr><td style="padding:24px 40px 0;" align="center">
    <img src="https://winetrailonline.com/email-refer-a-friend.png" width="420" alt="The Refer a Friend card in the app, showing friends referred, bonus points earned, and a Share Your Link button" style="display:block; max-width:100%; border-radius:12px; border:1px solid #e5ded0;">
  </td></tr>

  <tr><td style="padding:20px 40px 8px;" align="center">
    <a href="https://winetrailonline.com/profile#referral" class="twt-button-bg twt-button-text" style="display:inline-block; background:#5e1a2e; color:#faf6ee; text-decoration:none; font-size:15px; font-weight:600; padding:13px 32px; border-radius:999px;">
      Get Your Referral Link
    </a>
  </td></tr>`;

const SITE_FOOTER_LINE = `<tr><td style="padding:12px 40px 36px;" align="center">
    <p class="twt-muted-text" style="margin:0; font-size:13px; color:#76726a;">
      Or just open the app and pick back up: <a href="https://winetrailonline.com" class="twt-link" style="color:#5e1a2e;">winetrailonline.com</a>
    </p>
  </td></tr>`;

export const MEMBER_REENGAGEMENT_SUBJECT =
  "Come back and earn some points — plus a bonus for bringing a friend";

export const MEMBER_REENGAGEMENT_HTML = wrapEmail(`
  <tr><td style="padding:36px 40px 8px;">
    <p class="twt-headline" style="margin:0 0 4px; font-family:'Fraunces',Georgia,serif; font-size:24px; color:#24211d;">We miss you on the trail!</p>
    <p class="twt-body-text" style="margin:0; font-size:15px; line-height:1.6; color:#3a352e;">
      Hi {{name}}, it's been a little while since we've seen you on Tennessee Wine Trails — thought we'd check in.
    </p>
  </td></tr>

  <tr><td style="padding:16px 40px 0;">
    <p class="twt-eyebrow" style="margin:0 0 10px; font-size:13px; font-weight:700; letter-spacing:1px; text-transform:uppercase; color:#b0904f;">
      Here's what's waiting for you
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      <tr>
        <td class="twt-body-text" style="padding:6px 0; font-size:15px; color:#3a352e; vertical-align:top;">&#8226;&nbsp;&nbsp;<b class="twt-strong" style="color:#24211d;">Check in</b> at any winery on the trail to start earning points</td>
      </tr>
      <tr>
        <td class="twt-body-text" style="padding:6px 0; font-size:15px; color:#3a352e; vertical-align:top;">&#8226;&nbsp;&nbsp;<b class="twt-strong" style="color:#24211d;">Rate wines</b> you try for a few extra points each</td>
      </tr>
      <tr>
        <td class="twt-body-text" style="padding:6px 0; font-size:15px; color:#3a352e; vertical-align:top;">&#8226;&nbsp;&nbsp;<b class="twt-strong" style="color:#24211d;">Redeem points</b> for real discounts at the wineries you visit</td>
      </tr>
    </table>
  </td></tr>
${REFERRAL_CALLOUT}
${SITE_FOOTER_LINE}`);

export const NEWSLETTER_SUBJECT = "Need holiday weekend plans?";

function formatEventDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

function eventsSectionHtml(events: UpcomingEventForEmail[]): string {
  if (events.length === 0) {
    return `<tr><td style="padding:16px 40px 0;">
    <p class="twt-body-text" style="margin:0; font-size:15px; color:#3a352e;">
      No events on the calendar right now — check back soon, or open the app to see what each winery has planned.
    </p>
  </td></tr>`;
  }

  const cards = events
    .map((e) => {
      const when = `${formatEventDate(e.eventDate)}${e.eventTime ? ` &middot; ${e.eventTime}` : ""}`;
      return `<tr><td class="twt-event-bg" style="background:#faf6ee; border-radius:10px; padding:14px 18px; margin-bottom:10px;">
        <p style="margin:0; font-size:12px; font-weight:700; letter-spacing:0.5px; text-transform:uppercase; color:#b0904f;">${when}</p>
        <p class="twt-strong" style="margin:2px 0 0; font-family:'Fraunces',Georgia,serif; font-size:17px; color:#24211d;">${e.title}</p>
        <p class="twt-callout-text" style="margin:2px 0 0; font-size:13.5px; color:#3a352e;">${e.wineryName} &middot; ${e.wineryCity}, ${e.wineryState}</p>
        ${e.description ? `<p class="twt-callout-text" style="margin:6px 0 0; font-size:13.5px; line-height:1.5; color:#3a352e;">${e.description}</p>` : ""}
        <p style="margin:8px 0 0;"><a href="https://winetrailonline.com/winery/${e.winerySlug}" class="twt-link" style="color:#5e1a2e; font-size:13px; font-weight:600; text-decoration:none;">See more about ${e.wineryName} &rarr;</a></p>
      </td></tr>
      <tr><td style="height:10px; line-height:10px; font-size:0;">&nbsp;</td></tr>`;
    })
    .join("\n");

  return `<tr><td style="padding:16px 40px 0;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      ${cards}
    </table>
  </td></tr>`;
}

/** The "educational" newsletter — real upcoming events (fetched fresh each
 * time this page loads, see getUpcomingEventsForEmailAdmin) plus the
 * refer-a-friend perk. Unlike MEMBER_REENGAGEMENT_HTML this isn't a static
 * constant, since the events section depends on whatever's actually
 * scheduled right now. */
export function buildNewsletterHtml(events: UpcomingEventForEmail[]): string {
  return wrapEmail(`
  <tr><td style="padding:36px 40px 8px;">
    <p class="twt-headline" style="margin:0 0 4px; font-family:'Fraunces',Georgia,serif; font-size:24px; color:#24211d;">Need holiday weekend plans?</p>
    <p class="twt-body-text" style="margin:0; font-size:15px; line-height:1.6; color:#3a352e;">
      Hi {{name}}, here's what's coming up at wineries on Tennessee Wine Trails &mdash; and don't forget, <b class="twt-strong" style="color:#24211d;">checking in and tasting wine earns you points</b> every time you visit.
    </p>
  </td></tr>

  <tr><td style="padding:20px 40px 0;">
    <p class="twt-eyebrow" style="margin:0; font-size:13px; font-weight:700; letter-spacing:1px; text-transform:uppercase; color:#b0904f;">
      Upcoming Events
    </p>
  </td></tr>
${eventsSectionHtml(events)}
${REFERRAL_CALLOUT}
${SITE_FOOTER_LINE}`);
}
