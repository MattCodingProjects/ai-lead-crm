import { prisma } from "@/lib/db";

export type ActivityInput = {
  kind: string;
  summary: string;
  refType?: string;
  refId?: string;
  actor: string;
};

export async function logActivity(input: ActivityInput): Promise<void> {
  try {
    await prisma.activityLog.create({ data: input });
  } catch (err) {
    console.error("[activity-log] write failed:", err);
  }
}
