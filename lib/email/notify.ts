import nodemailer, { type Transporter } from "nodemailer";

export type NotifyOutcome = "awaiting_approval" | "auto_sending" | "agent_failed";

export type NotifiedLead = {
  id: string;
  name: string;
  company: string | null;
  email: string | null;
  phone: string | null;
  teamSize: string | null;
  source: string;
  campaign: string | null;
  message: string;
};

export type LeadNotificationInput = {
  lead: NotifiedLead;
  score: number | null;
  confidence: number | null;
  outcome: NotifyOutcome;
};

const NOT_PROVIDED = "(not provided)";

function orNotProvided(value: string | null): string {
  return value && value.trim() !== "" ? value : NOT_PROVIDED;
}

export function renderNotificationSubject(input: LeadNotificationInput): string {
  return `New lead — ${input.lead.name} (${input.lead.source})`;
}

// Pure so it can be unit-tested without a transport or DB — same reasoning as
// renderReplyHtml in ./send.ts. Plain text on purpose: the reader is Matt, not
// a client, so there is no branding to preserve and nothing to escape.
export function renderNotificationText(input: LeadNotificationInput): string {
  const { lead, score, confidence, outcome } = input;

  const outcomeLine =
    outcome === "awaiting_approval"
      ? "Draft reply is awaiting approval in the CRM."
      : outcome === "auto_sending"
        ? `The agent is auto-sending this reply (confidence ${confidence ?? NOT_PROVIDED}).`
        : "The agent could not draft a reply — this lead needs manual attention.";

  return [
    `Name:     ${lead.name}`,
    `Company:  ${orNotProvided(lead.company)}`,
    `Email:    ${orNotProvided(lead.email)}`,
    `Phone:    ${orNotProvided(lead.phone)}`,
    `Team:     ${orNotProvided(lead.teamSize)}`,
    `Source:   ${lead.source}`,
    `Campaign: ${orNotProvided(lead.campaign)}`,
    `Score:    ${score === null ? NOT_PROVIDED : String(score)}`,
    "",
    lead.message,
    "",
    outcomeLine,
  ].join("\n");
}

// Deliberately NOT requiredEnv() like ./send.ts. A lead reply that silently
// fails to send is worse than an error, so send.ts throws. A notification is
// the opposite: it must never disturb ingestion, so an unconfigured notifier
// is a supported state, not a fault. Matt pastes NOTIFY_SMTP_PASS onto the
// VPS himself; until then this is a no-op.
export function isNotifyConfigured(): boolean {
  const pass = process.env.NOTIFY_SMTP_PASS;
  return typeof pass === "string" && pass.trim() !== "";
}

let notifyTransport: Transporter | null = null;

function getNotifyTransport(): Transporter {
  if (!notifyTransport) {
    const port = Number(process.env.NOTIFY_SMTP_PORT ?? "587");
    notifyTransport = nodemailer.createTransport({
      host: process.env.NOTIFY_SMTP_HOST ?? "smtp.gmail.com",
      port,
      secure: port === 465,
      requireTLS: true,
      connectionTimeout: 20_000,
      auth: {
        user: process.env.NOTIFY_SMTP_USER ?? "",
        pass: process.env.NOTIFY_SMTP_PASS ?? "",
      },
    });
  }
  return notifyTransport;
}

export async function sendLeadNotification(input: LeadNotificationInput): Promise<void> {
  if (!isNotifyConfigured()) {
    console.warn("[notify] NOTIFY_SMTP_PASS is empty — skipping notification for lead", input.lead.id);
    return;
  }
  await getNotifyTransport().sendMail({
    from: process.env.NOTIFY_FROM ?? "Greyline CRM <ops@example.com>",
    to: process.env.NOTIFY_TO ?? "admin@example.com",
    subject: renderNotificationSubject(input),
    text: renderNotificationText(input),
  });
}
