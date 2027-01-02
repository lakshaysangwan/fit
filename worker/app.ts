import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { HTTPException } from "hono/http-exception";
import { secureHeaders } from "hono/secure-headers";
import { originGuard } from "./lib/guards";
import { apiError } from "./lib/http";
import { authRoutes } from "./routes/auth";
import { syncRoutes } from "./routes/sync";
import type { AppEnv } from "./types";

/** Room for a full push of 50 long workouts. */
const MAX_BODY_BYTES = 1024 * 1024;

export const app = new Hono<AppEnv>().basePath("/api");

app.use(
  secureHeaders({
    contentSecurityPolicy: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
    referrerPolicy: "no-referrer",
    xFrameOptions: "DENY",
  }),
);
app.use(async (c, next) => {
  await next();
  c.res.headers.set("cache-control", "no-store");
});
app.use(originGuard);
app.use(
  bodyLimit({
    maxSize: MAX_BODY_BYTES,
    onError: () => {
      throw apiError(413, "This is too large to save in one go");
    },
  }),
);

/** What the sign-up page needs to know before anyone is signed in. */
app.get("/config", (c) => c.json({ signupCodeRequired: Boolean(c.env.SIGNUP_CODE) }));
app.route("/auth", authRoutes);
app.route("/sync", syncRoutes);

app.notFound(() => apiError(404, "Not found").getResponse());
app.onError((err, c) => {
  if (err instanceof HTTPException) return err.res ?? apiError(500, "Something went wrong").getResponse();
  // Query errors may include the SQL and every bound value. Log only the error category.
  const cause = err.cause;
  const code = cause instanceof Error && /\bSQLITE_[A-Z_]+\b/.exec(cause.message)?.[0];
  console.error(JSON.stringify({ event: "error", method: c.req.method, path: c.req.routePath, cause: code || (cause instanceof Error ? cause.name : err.name) }));
  return apiError(500, "Something went wrong. Try again.").getResponse();
});
