-- AlterEnum
ALTER TYPE "LeadSource" ADD VALUE 'google';

-- AlterTable
ALTER TABLE "AgentSettings" ADD COLUMN     "channelGoogle" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "Lead" ADD COLUMN     "gclid" TEXT;
