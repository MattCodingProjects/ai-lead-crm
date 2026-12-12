import { prisma } from "@/lib/db";
import type { AgentSettings } from "@prisma/client";

// Singleton row, id "settings". Schema defaults (thresholdPct 85, all five
// channel toggles true) apply on first read via upsert.
export async function getSettings(): Promise<AgentSettings> {
  return prisma.agentSettings.upsert({
    where: { id: "settings" },
    update: {},
    create: { id: "settings" },
  });
}

export type AgentSettingsPatch = Partial<{
  thresholdPct: number;
  channelMeta: boolean;
  channelWebsite: boolean;
  channelWhatsapp: boolean;
  channelEmail: boolean;
  channelGoogle: boolean;
}>;

export async function updateSettings(patch: AgentSettingsPatch): Promise<AgentSettings> {
  await getSettings();
  return prisma.agentSettings.update({ where: { id: "settings" }, data: patch });
}
