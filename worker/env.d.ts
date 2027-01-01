// Secrets are not in wrangler.jsonc, so `wrangler types` cannot see them.
interface Env {
  /** Resend API key. Without it, production refuses sign-ups and resets instead of silently sending nothing. */
  RESEND_API_KEY?: string;
  /** When set, signing up needs this invite code. */
  SIGNUP_CODE?: string;
}
