/** Where the page for newcomers is, next to "/", where only someone signed out sees it. */
export const WELCOME_PATH = "/welcome";
export const PRIVACY_PATH = "/privacy";
export const DELETE_PATH = "/delete-account";

/** The pages that are not part of the app, and their files. FitPlugin.java and wrangler.jsonc list the addresses too. */
export const PUBLIC_PAGES: Record<string, string> = {
  [WELCOME_PATH]: "/welcome.html",
  [PRIVACY_PATH]: "/privacy.html",
  [DELETE_PATH]: "/delete-account.html",
};
