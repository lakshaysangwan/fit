import { describe, expect, it } from "vitest";
import { emails } from "../worker/lib/email";
import { renderEmail } from "../worker/lib/emailTemplate";

const ORIGIN = "https://fit.test";

describe("emails", () => {
  it.each([
    ["verify", "24 hours"],
    ["reset", "1 hour"],
  ] as const)("gives the %s link and how long it works, in both versions", (kind, lifetime) => {
    const { html, text } = renderEmail(emails[kind](ORIGIN, "abc123"));
    const link = `${ORIGIN}/${kind}#abc123`;
    // The button, and the plain link for when it does not work.
    expect(html.split(`href="${link}"`)).toHaveLength(3);
    expect(html).toContain(`>${link}</a>`);
    expect(text.split("\n")).toContain(link);
    for (const version of [html, text]) expect(version).toContain(`This link works for ${lifetime}.`);
  });

  it("loads nothing from the internet, so nothing can be blocked or tracked", () => {
    const { html } = renderEmail(emails.verify(ORIGIN, "abc123"));
    expect(html).not.toMatch(/<img|<link|<script|src=|url\(|@import/i);
  });

  it("shows special characters as text", () => {
    const { html } = renderEmail({ ...emails.verify(ORIGIN, "a&b"), intro: `<b>"Tom" & 'Jo'</b>` });
    expect(html).toContain("&lt;b&gt;&quot;Tom&quot; &amp; &#39;Jo&#39;&lt;/b&gt;");
    expect(html).toContain(`href="${ORIGIN}/verify#a&amp;b"`);
  });
});
