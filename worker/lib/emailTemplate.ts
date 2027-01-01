import { APP_NAME } from "@shared/app";

export interface Email {
  subject: string;
  /** What the inbox shows after the subject. */
  preview: string;
  title: string;
  intro: string;
  action: { label: string; url: string };
  expiry: string;
  /** What to do when someone else asked for this email. */
  notYou: string;
  reason: string;
}

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escape = (text: string) => text.replace(/[&<>"']/g, (char) => ESCAPES[char]!);

const FONT = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
/** Keeps inboxes from filling the preview with the text that follows it. */
const PREVIEW_PADDING = "&#847;&zwnj;&nbsp;".repeat(60);

/** The dark colours of src/theme.ts. The light ones are inline, for mail apps that drop this block. */
const DARK_STYLES = `
@media (prefers-color-scheme: dark) {
  .page { background-color: #0e1515 !important; }
  .card { background-color: #182120 !important; border-color: #30403d !important; }
  .strong { color: #f1f8f6 !important; }
  .soft { color: #adc0ba !important; }
  .line { border-color: #30403d !important; }
  .link { color: #65e5ae !important; }
  .button { background-color: #65e5ae !important; }
  .button a { color: #052c20 !important; }
}`;

/** Tables and inline styles, because Outlook on Windows lays emails out like Word. No images, so nothing can be blocked. */
function toHtml(email: Email): string {
  const url = escape(email.action.url);
  const site = new URL(email.action.url);
  const small = `${FONT};font-size:14px;line-height:21px;color:#536661`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
<title>${escape(email.subject)}</title>
<style>:root { color-scheme: light dark; supported-color-schemes: light dark; }${DARK_STYLES}
</style>
</head>
<body class="page" style="margin:0;padding:0;background-color:#f6f8f9">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${escape(email.preview)}${PREVIEW_PADDING}</div>
<table role="presentation" class="page" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f6f8f9" style="background-color:#f6f8f9">
<tr><td align="center" style="padding:24px 12px">
<!--[if mso]><table role="presentation" width="480" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:480px">
<tr><td class="card" bgcolor="#ffffff" style="background-color:#ffffff;border:1px solid #dee6e4;border-radius:16px;padding:28px 24px">
<p class="link" style="margin:0 0 24px;${FONT};font-size:24px;line-height:28px;font-weight:800;letter-spacing:-0.5px;color:#007a55">${APP_NAME}</p>
<h1 class="strong" style="margin:0 0 12px;${FONT};font-size:26px;line-height:32px;font-weight:700;letter-spacing:-0.5px;color:#122622">${escape(email.title)}</h1>
<p class="strong" style="margin:0 0 24px;${FONT};font-size:16px;line-height:24px;color:#122622">${escape(email.intro)}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr><td class="button" align="center" bgcolor="#007a55" style="background-color:#007a55;border-radius:12px;mso-padding-alt:16px 24px"><a href="${url}" style="display:block;padding:16px 24px;${FONT};font-size:17px;line-height:24px;font-weight:700;color:#ffffff;text-decoration:none">${escape(email.action.label)}</a></td></tr>
</table>
<p class="soft" style="margin:16px 0 0;${small}">${escape(email.expiry)}</p>
<p class="soft line" style="margin:24px 0 0;padding-top:20px;border-top:1px solid #dee6e4;${small}">Button not working? Copy this link into your browser:<br><a class="link" href="${url}" style="color:#007a55;word-break:break-all">${url}</a></p>
<p class="soft" style="margin:16px 0 0;${small}"><strong class="strong" style="color:#122622">Didn't ask for this?</strong> ${escape(email.notYou)}</p>
</td></tr>
<tr><td align="center" style="padding:20px 24px 0">
<p class="soft" style="margin:0;${FONT};font-size:13px;line-height:20px;color:#536661">${escape(email.reason)}<br><a class="link" href="${escape(site.origin)}/" style="color:#007a55">${escape(site.host)}</a></p>
</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>`;
}

function toText(email: Email): string {
  return [email.title, email.intro, `${email.action.label}:\n${email.action.url}`, email.expiry, `Didn't ask for this? ${email.notYou}`, `${email.reason}\n${new URL(email.action.url).origin}/`].join("\n\n") + "\n";
}

export const renderEmail = (email: Email) => ({ text: toText(email), html: toHtml(email) });
