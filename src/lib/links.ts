const SITE_HOST = "fit.lakshaysangwan.dev";

/** The pages of the app. The start page of the address is the website's, and stays in the browser. android/app/src/main/AndroidManifest.xml lists the same ones, for Android to ask about. */
const PAGES = /^\/(?:(?:week|history|progress|routines)(?:\/.*)?|workout|settings|login|signup|check-email|forgot|verify|reset)$/;

/**
 * The page inside the app for a link to the website, with the secret of an emailed link still behind `#`. Null for
 * anything else: another app can send any text at all, and must not be able to open more than the website would.
 */
export function pageOfLink(link: string): string | null {
  // URL.parse would do without this, but older phones do not know it.
  if (!URL.canParse(link)) return null;
  const url = new URL(link);
  if (url.protocol !== "https:" || url.host !== SITE_HOST || url.username || url.password) return null;
  return PAGES.test(url.pathname) ? url.pathname + url.search + url.hash : null;
}

/** The page to go to for a link, or null when it only brings the app to the front: whoever is in a workout stays there. */
export function pageToOpen(link: string): string | null {
  const page = pageOfLink(link);
  // "Open in app" on the website (src/components/GetApp.tsx). The app shows its sign-in page by itself when it is needed.
  return page === "/login" ? null : page;
}
