import nodemailer, { type Transporter } from "nodemailer";

export type SendLeadReplyInput = {
  leadId: string;
  to: string;
  subject: string;
  body: string;
  signature?: string;
};

// Shared by both send paths (agent auto-send and human approve) so the
// subject line can't drift between them — see lib/agent/run.ts and
// lib/repos/replies.ts.
export const LEAD_REPLY_SUBJECT = "Re: your enquiry — Greyline Group";

const SIGNATURE = "Greyline Group · Managed IT, Cape Town · example.com";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Pure so it can be unit-tested without a transport/DB. Inline styles only —
// email clients strip <style> blocks — and no remote images/script, so the
// message stays simple and spam-filter-friendly.
export function renderReplyHtml(body: string, signature: string): string {
  const paragraphs = body
    .split(/\n{2,}/)
    .map((para) => escapeHtml(para).replace(/\n/g, "<br>"))
    .filter((para) => para.length > 0);

  const bodyHtml = paragraphs.map((para) => `<p style="margin:0 0 16px;">${para}</p>`).join("");

  return `<!DOCTYPE html>
<html>
<body style="margin:0;padding:0;background:#f4f4f5;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:24px 0;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;">
<tr><td style="background:#0d1b2a;padding:20px 28px;">
<span style="font-family:Georgia,'Times New Roman',serif;font-size:18px;color:#ffffff;letter-spacing:0.5px;">Greyline Group</span>
</td></tr>
<tr><td style="padding:28px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;font-size:15px;line-height:1.6;color:#1a1a1a;">
${bodyHtml}
<hr style="border:none;border-top:1px solid #e5e7eb;margin:20px 0;">
<p style="margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;font-size:13px;color:#6b7280;">${escapeHtml(signature)}</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`sendLeadReply: missing required env var ${name}`);
  return value;
}

// Lazy so a missing env var only throws when a send is actually attempted
// (tests/build never construct a transport that doesn't exist yet).
let transport: Transporter | null = null;

function getTransport(): Transporter {
  if (!transport) {
    const port = Number(requiredEnv("SMTP_PORT"));
    transport = nodemailer.createTransport({
      host: requiredEnv("SMTP_HOST"),
      port,
      // 465 is implicit-TLS; 587 is plaintext-then-STARTTLS. requireTLS keeps
      // 587 from ever falling back to an unencrypted session.
      secure: port === 465,
      requireTLS: true,
      connectionTimeout: 20_000,
      auth: {
        user: requiredEnv("SMTP_USER"),
        pass: requiredEnv("SMTP_PASS"),
      },
    });
  }
  return transport;
}

export async function sendLeadReply(input: SendLeadReplyInput): Promise<void> {
  const from = requiredEnv("MAIL_FROM");
  const signature = input.signature ?? SIGNATURE;
  await getTransport().sendMail({
    from,
    to: input.to,
    subject: input.subject,
    text: `${input.body}\n\n—\n${signature}`,
    html: renderReplyHtml(input.body, signature),
  });
}
