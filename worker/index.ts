import { app } from "./app";

/** Only /api/* reaches the Worker; Cloudflare serves every other path straight from the built files. */
export default { fetch: app.fetch } satisfies ExportedHandler<Env>;
