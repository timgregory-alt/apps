import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // Staff/account areas have nothing worth indexing, and /redeem in
      // particular can expose a specific guest's one-time reward code in
      // the URL — that must never end up in a search index.
      disallow: ["/admin", "/portal", "/api", "/profile", "/redeem", "/reset-password", "/update-password", "/t/"],
    },
    sitemap: "https://winetrailonline.com/sitemap.xml",
  };
}
