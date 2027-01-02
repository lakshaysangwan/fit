import { PUBLIC_PAGES, WELCOME_PATH } from "@shared/pages";
import { app } from "./app";
import { hasSessionCookie } from "./lib/session";

/**
 * The start page is the app for someone signed in and the welcome page for everyone else. Deciding here means that
 * neither ever shows the other first. An installed app answers "/" on the device, without coming here.
 */
async function servePage(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/(.)\/$/, "$1");
  const file = path === "/" ? (hasSessionCookie(request) ? "/index.html" : PUBLIC_PAGES[WELCOME_PATH]!) : PUBLIC_PAGES[path];
  if (!file) return env.ASSETS.fetch(request);
  const page = await env.ASSETS.fetch(new Request(new URL(file, url), request));
  const res = new Response(page.body, page);
  res.headers.set("cache-control", "private, no-cache");
  res.headers.set("vary", "Cookie");
  return res;
}

/** wrangler.jsonc says which paths reach the Worker; Cloudflare serves every other one straight from the built files. */
export default {
  fetch: (request, env, ctx) => (new URL(request.url).pathname.startsWith("/api/") ? app.fetch(request, env, ctx) : servePage(request, env)),
} satisfies ExportedHandler<Env>;
