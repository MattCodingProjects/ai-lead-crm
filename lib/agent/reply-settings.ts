import { prisma } from "@/lib/db";
import type { ReplySettings } from "@prisma/client";

// Singleton row, id "reply-settings". Schema defaults (signature/subject
// matching the current hardcoded lib/email/send.ts values, empty guidance,
// empty serviceIntros map) apply on first read via upsert.
export async function getReplySettings(): Promise<ReplySettings> {
  return prisma.replySettings.upsert({
    where: { id: "reply-settings" },
    update: {},
    create: { id: "reply-settings" },
  });
}

export type ReplySettingsPatch = Partial<{
  signature: string;
  subject: string;
  agentGuidance: string;
  serviceIntros: Record<string, string>;
}>;

export async function updateReplySettings(patch: ReplySettingsPatch): Promise<ReplySettings> {
  await getReplySettings();
  return prisma.replySettings.update({ where: { id: "reply-settings" }, data: patch });
}
