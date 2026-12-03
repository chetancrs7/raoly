/** The product name in emails. */
export const EMAIL_BRAND = 'Raoly';

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Text for HTML: anything you didn't write yourself goes through this. */
export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ESCAPES[c] ?? c);
}

/**
 * The HTML around every email Raoly sends: a centred white card on grey,
 * table-based and inline-styled because that's what email clients render.
 * `title` is escaped here; `body` is HTML you've built (escape what goes in
 * it). Shared by every email (the test email now, the digest later).
 */
export function renderEmailShell(opts: { title: string; body: string }): string {
  const title = escapeHtml(opts.title);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#18181b;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:24px 12px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px;border:1px solid #e4e4e7;">
<tr><td style="padding:20px 24px;border-bottom:1px solid #e4e4e7;">
<div style="font-size:13px;font-weight:600;color:#71717a;">${EMAIL_BRAND}</div>
<div style="font-size:20px;font-weight:600;margin-top:4px;">${title}</div>
</td></tr>
<tr><td style="padding:20px 24px;font-size:14px;line-height:1.6;">
${opts.body}
</td></tr>
<tr><td style="padding:16px 24px;border-top:1px solid #e4e4e7;font-size:12px;color:#a1a1aa;">
Sent by your own ${EMAIL_BRAND}, from your Gmail.
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}
