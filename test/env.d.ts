declare namespace Cloudflare {
  interface Env {
    TEST_MIGRATIONS: import("cloudflare:test").D1Migration[];
    RESEND_API_KEY?: string;
    SIGNUP_CODE?: string;
  }
  interface GlobalProps {
    mainModule: typeof import("../worker/index");
  }
}
